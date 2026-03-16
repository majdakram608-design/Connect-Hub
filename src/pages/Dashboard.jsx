import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useNavigate } from 'react-router-dom';
import FriendList from '../components/FriendList';

export default function Dashboard({ session }) {
  const [profile, setProfile] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [friends, setFriends] = useState([]);
  const [requests, setRequests] = useState([]);
  const [onlineUsers, setOnlineUsers] = useState(new Set());
  const userId = session.user.id;
  const navigate = useNavigate();

  useEffect(() => {
    fetchProfile();
    fetchFriendsData();

    // Subscribe to friends real-time updates
    const friendsChannel = supabase
      .channel('public:friends')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friends' }, () => {
        fetchFriendsData();
      })
      .subscribe();

    // Setup global presence tracker for dashboard
    const presenceChannel = supabase.channel('global_presence', {
        config: { presence: { key: userId } }
    });

    presenceChannel
      .on('presence', { event: 'sync' }, () => {
        const state = presenceChannel.presenceState();
        const activeIds = new Set();
        Object.values(state).forEach(presences => {
            presences.forEach(p => activeIds.add(p.user_id));
        });
        setOnlineUsers(activeIds);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
           await presenceChannel.track({ user_id: userId, online_at: new Date().toISOString() });
        }
      });

    return () => {
      presenceChannel.untrack();
      supabase.removeChannel(presenceChannel);
      supabase.removeChannel(friendsChannel);
    };
  }, [userId]);

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      if (searchQuery.length > 2) searchUsers();
      else setSearchResults([]);
    }, 500);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

  const fetchProfile = async () => {
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).single();
    if (data) setProfile(data);
  };

  const fetchFriendsData = async () => {
    const { data: acceptedData } = await supabase
      .from('friends')
      .select(`id, user1_id, user2_id, user1:profiles!user1_id(id, name, email), user2:profiles!user2_id(id, name, email)`)
      .eq('status', 'accepted')
      .or(`user1_id.eq.${userId},user2_id.eq.${userId}`);
      
    if (acceptedData) {
      const formattedFriends = acceptedData.map(record => 
        record.user1_id === userId ? { ...record.user2, friendRecordId: record.id } : { ...record.user1, friendRecordId: record.id }
      );
      setFriends(formattedFriends);
    }

    const { data: requestData } = await supabase
      .from('friends')
      .select(`id, sender:profiles!user1_id(id, name, email)`)
      .eq('status', 'pending')
      .eq('user2_id', userId);

    if (requestData) {
      const formattedRequests = requestData.map(record => ({ requestId: record.id, ...record.sender }));
      setRequests(formattedRequests);
    }
  };

  const searchUsers = async () => {
    const { data } = await supabase
      .from('profiles')
      .select('id, name, email')
      .ilike('email', `%${searchQuery}%`)
      .neq('id', userId)
      .limit(5);
    
    setSearchResults(data || []);
  };

  const sendFriendRequest = async (targetId) => {
    const { error } = await supabase
      .from('friends')
      .insert({ user1_id: userId, user2_id: targetId, status: 'pending' });
    
    if (!error) {
       setSearchResults(prev => prev.filter(user => user.id !== targetId));
       alert("تم إرسال طلب الصداقة!");
    } else {
       alert("الطلب مرسل مسبقاً أو حدث خطأ.");
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/login');
  };

  // Map online users into the friends list
  const friendsWithStatus = friends.map(f => ({
      ...f,
      isOnline: onlineUsers.has(f.id)
  }));

  return (
    <div id="dashboard-page" className="page" dir="ltr">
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
              {searchResults.length === 0 && searchQuery.length > 2 ? (
                <div style={{ padding: '1rem', color: 'white' }}>لم يتم العثور على نتائج</div>
              ) : (
                searchResults.map(user => (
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
                ))
              )}
            </div>
          </div>

          <div className="friends-section" dir="rtl">
            <FriendList friends={friendsWithStatus} requests={requests} fetchFriendsData={fetchFriendsData} />
          </div>
        </aside>

        {/* Main Chat Area (Empty State for Dashboard) */}
        <main className="chat-area">
          <div id="no-chat-selected" className="flex-center full-height">
            <div className="empty-state">
              <i className="fa-regular fa-comments"></i>
              <h3 dir="rtl">اختر صديقاً لبدء المحادثة</h3>
              <p style={{ marginTop: '0.5rem', color: 'var(--text-muted)' }}>استمتع بمكالمات فيديو وصوت مجانية.</p>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
