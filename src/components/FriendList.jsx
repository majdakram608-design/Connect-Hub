import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';

export default function FriendList({ friends, requests, fetchFriendsData }) {
  const navigate = useNavigate();

  const handleAccept = async (requestId) => {
    const { error } = await supabase
      .from('friends')
      .update({ status: 'accepted' })
      .eq('id', requestId);
    if (!error) fetchFriendsData();
  };

  const handleReject = async (requestId) => {
    const { error } = await supabase
      .from('friends')
      .delete()
      .eq('id', requestId);
    if (!error) fetchFriendsData();
  };

  return (
    <>
      <div className="tabs">
        <button className="tab active" data-tab="friends">الأصدقاء</button>
        <button className="tab" data-tab="requests">الطلبات <span id="req-count" className="badge">{requests.length}</span></button>
      </div>

      <div className="tab-content active" id="tab-friends" style={{ display: 'block' }}>
        <ul id="friends-list" className="user-list">
          {friends.length === 0 ? (
            <p style={{ padding: '1rem', color: 'var(--text-muted)' }}>لا يوجد أصدقاء بعد.</p>
          ) : (
            friends.map(friend => (
              <li key={friend.id} className="user-item" onClick={() => navigate(`/chat/${friend.id}`)}>
                <div className="avatar" style={{ position: 'relative' }}>
                  {friend.name?.charAt(0).toUpperCase() || '?'}
                  {friend.isOnline && (
                     <div style={{
                       position: 'absolute',
                       bottom: 0,
                       right: 0,
                       width: '12px',
                       height: '12px',
                       backgroundColor: 'var(--success)',
                       borderRadius: '50%',
                       border: '2px solid var(--bg-card)'
                     }}></div>
                  )}
                </div>
                <div className="user-info">
                  <h3>{friend.name}</h3>
                  <p style={{ color: friend.isOnline ? 'var(--success)' : 'inherit' }}>
                    {friend.isOnline ? 'متصل' : 'غير متصل'}
                  </p> 
                </div>
              </li>
            ))
          )}
        </ul>
      </div>

      <div className="tab-content" id="tab-requests" style={{ display: requests.length > 0 ? 'block' : 'none' }}>
        <ul id="requests-list" className="user-list">
          {requests.map(req => (
            <li key={req.requestId} className="user-item">
              <div className="avatar">{req.name.charAt(0).toUpperCase()}</div>
              <div className="user-info">
                <h3>{req.name}</h3>
              </div>
              <div className="actions">
                <button className="btn-small btn-accept" onClick={() => handleAccept(req.requestId)}>
                  <i className="fa-solid fa-check"></i>
                </button>
                <button className="btn-small btn-reject" onClick={() => handleReject(req.requestId)}>
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
