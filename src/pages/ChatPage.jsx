import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';
import ChatWindow from '../components/ChatWindow';
import MessageInput from '../components/MessageInput';
import FriendList from '../components/FriendList';
import CallModal from '../components/CallModal';
import useWebRTC from '../hooks/useWebRTC';

export default function ChatPage({ session }) {
  const { userId: friendId } = useParams();
  const navigate = useNavigate();
  const currentUserId = session.user.id;
  
  const [profile, setProfile] = useState(null);
  const [friend, setFriend] = useState(null);
  const [friends, setFriends] = useState([]);
  const [requests, setRequests] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);

  // Realtime Enhancements
  const [isTyping, setIsTyping] = useState(false);
  const [isOnline, setIsOnline] = useState(false);
  const [chatChannel, setChatChannel] = useState(null);

  // Search state for sidebar
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);

  // WebRTC
  const { 
    callStatus, callType, localStream, remoteStream, 
    startCall, acceptCall, rejectCall, endCall 
  } = useWebRTC(chatChannel, currentUserId, friendId);

  useEffect(() => {
    fetchProfile();
    fetchFriendsData();
    fetchFriendProfile();
    fetchMessages();

    // Setup Chat Channel for Realtime (Messages, Typing, WebRTC)
    const channelId = `chat_${[currentUserId, friendId].sort().join('_')}`;
    const channel = supabase.channel(channelId, {
      config: {
        presence: { key: currentUserId },
        broadcast: { ack: true }
      }
    });

    setChatChannel(channel);

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        // Check if friend is online
        const friendOnline = Object.values(state).flat().some(p => p.user_id === friendId);
        setIsOnline(friendOnline);
      })
      .on('broadcast', { event: 'typing' }, (payload) => {
        if (payload.payload.userId === friendId) {
          setIsTyping(payload.payload.isTyping);
        }
      })
      .on('postgres_changes', { 
        event: 'INSERT', 
        schema: 'public', 
        table: 'messages',
        filter: `or(and(sender_id.eq.${currentUserId},receiver_id.eq.${friendId}),and(sender_id.eq.${friendId},receiver_id.eq.${currentUserId}))`
      }, (payload) => {
        setMessages(prev => [...prev, payload.new]);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
           await channel.track({ user_id: currentUserId, online_at: new Date().toISOString() });
        }
      });

    // Sidebar Friends update
    const friendsChannel = supabase.channel('public:friends')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friends' }, () => {
        fetchFriendsData();
      })
      .subscribe();

    return () => {
      channel.untrack();
      supabase.removeChannel(channel);
      supabase.removeChannel(friendsChannel);
    };
  }, [friendId, currentUserId]);
  
  // Sidebar Search debounce
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      if (searchQuery.length > 2) searchUsers();
      else setSearchResults([]);
    }, 500);
    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

  const fetchProfile = async () => {
    const { data } = await supabase.from('profiles').select('*').eq('id', currentUserId).single();
    if (data) setProfile(data);
  };

  const fetchFriendsData = async () => {
    const { data: acceptedData } = await supabase
      .from('friends')
      .select(`id, user1_id, user2_id, user1:profiles!user1_id(id, name, email), user2:profiles!user2_id(id, name, email)`)
      .eq('status', 'accepted')
      .or(`user1_id.eq.${currentUserId},user2_id.eq.${currentUserId}`);
      
    if (acceptedData) {
      const formattedFriends = acceptedData.map(record => 
        record.user1_id === currentUserId ? { ...record.user2, friendRecordId: record.id } : { ...record.user1, friendRecordId: record.id }
      );
      setFriends(formattedFriends);
    }

    const { data: requestData } = await supabase
      .from('friends')
      .select(`id, sender:profiles!user1_id(id, name, email)`)
      .eq('status', 'pending')
      .eq('user2_id', currentUserId);

    if (requestData) {
      const formattedRequests = requestData.map(record => ({ requestId: record.id, ...record.sender }));
      setRequests(formattedRequests);
    }
  };

  const fetchFriendProfile = async () => {
    const { data } = await supabase.from('profiles').select('name, email').eq('id', friendId).single();
    if (data) setFriend(data);
  };

  const fetchMessages = async () => {
    const { data } = await supabase
      .from('messages')
      .select('*')
      .or(`and(sender_id.eq.${currentUserId},receiver_id.eq.${friendId}),and(sender_id.eq.${friendId},receiver_id.eq.${currentUserId})`)
      .order('created_at', { ascending: true });
      
    if (data) setMessages(data);
    setLoading(false);
  };

  const searchUsers = async () => {
    const { data } = await supabase.from('profiles').select('id, name, email').ilike('email', `%${searchQuery}%`).neq('id', currentUserId).limit(5);
    setSearchResults(data || []);
  };

  const sendFriendRequest = async (targetId) => {
    const { error } = await supabase.from('friends').insert({ user1_id: currentUserId, user2_id: targetId, status: 'pending' });
    if (!error) {
       setSearchResults(prev => prev.filter(user => user.id !== targetId));
       alert("تم إرسال طلب الصداقة!");
    } else {
       alert("الطلب مرسل مسبقاً أو حدث خطأ.");
    }
  };

  const handleTyping = (typingState) => {
    if (chatChannel) {
      chatChannel.send({
        type: 'broadcast',
        event: 'typing',
        payload: { userId: currentUserId, isTyping: typingState }
      });
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/login');
  };

  return (
    <div id="dashboard-page" className="page" dir="ltr">
      <CallModal 
        callStatus={callStatus}
        callType={callType}
        friendName={friend?.name}
        localStream={localStream}
        remoteStream={remoteStream}
        acceptCall={acceptCall}
        rejectCall={rejectCall}
        endCall={endCall}
      />
      <div className="layout">
        {/* Sidebar */}
        <aside className="sidebar">
          <div className="brand" dir="rtl" onClick={() => navigate('/dashboard')} style={{cursor: 'pointer'}}>
            <h2><i className="fa-solid fa-earth-americas"></i> ConnectHub</h2>
          </div>
          
          <div className="user-profile">
            <div className="avatar" id="my-avatar">
              {profile?.name ? profile.name.charAt(0).toUpperCase() : '?'}
            </div>
            <div className="user-info">
              <h3 id="my-name">{profile?.name || 'جاري التحميل...'}</h3>
              <p id="my-email">{profile?.email}</p>
            </div>
            <button id="logout-btn" title="تسجيل الخروج" onClick={handleLogout}>
              <i className="fa-solid fa-right-from-bracket"></i>
            </button>
          </div>

          <div className="sidebar-search">
            <div className="search-box">
              <i className="fa-solid fa-magnifying-glass"></i>
              <input 
                type="text" 
                id="search-users-input" 
                placeholder="ابحث عن أصدقاء بالبريد..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                dir="rtl"
              />
            </div>
            <div id="search-results" className={`search-results ${searchResults.length === 0 ? 'hidden' : ''}`} dir="rtl">
               {/* Search Results hidden for brevity, same as before */}
               {searchResults.map(user => (
                  <div key={user.id} className="user-item">
                    <div className="avatar" style={{width: '32px', height: '32px', fontSize: '1rem'}}>
                      {user.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="user-info">
                      <h3>{user.name}</h3>
                      <p>{user.email}</p>
                    </div>
                    <button className="btn-small" onClick={() => sendFriendRequest(user.id)}>
                      <i className="fa-solid fa-user-plus"></i>
                    </button>
                  </div>
                ))}
            </div>
          </div>

          <div className="friends-section" dir="rtl">
            <FriendList friends={friends} requests={requests} fetchFriendsData={fetchFriendsData} />
          </div>
        </aside>

        {/* Main Chat Area */}
        <main className="chat-area">
          <div id="active-chat" className="full-height flex-col">
            <div className="chat-header" dir="rtl">
              <div className="chat-user-info">
                <div className="avatar" id="chat-avatar">{friend?.name?.charAt(0).toUpperCase() || '?'}</div>
                <div>
                  <h3 id="chat-friend-name">{friend?.name || 'جاري التحميل...'}</h3>
                  <p style={{ fontSize: '0.8rem', color: isOnline ? 'var(--success)' : 'var(--text-muted)' }}>
                    {isTyping ? "يكتب الآن..." : (isOnline ? "متصل الآن" : "غير متصل")}
                  </p>
                </div>
              </div>
              <div className="chat-actions">
                <button className="action-btn call-btn" onClick={() => startCall('audio')} title="مكالمة صوتية"><i className="fa-solid fa-phone"></i></button>
                <button className="action-btn call-btn" onClick={() => startCall('video')} title="مكالمة فيديو"><i className="fa-solid fa-video"></i></button>
              </div>
            </div>

            {loading ? (
              <div className="flex-center full-height">جاري تحميل الرسائل...</div>
            ) : (
              <ChatWindow messages={messages} currentUserId={currentUserId} />
            )}

            <MessageInput 
              senderId={currentUserId} 
              receiverId={friendId} 
              onTyping={handleTyping}
            />
          </div>
        </main>
      </div>
    </div>
  );
}
