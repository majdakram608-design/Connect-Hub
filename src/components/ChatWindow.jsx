import { useEffect, useRef, useState } from 'react';

export default function ChatWindow({ messages, currentUserId, friendName }) {
  const scrollRef = useRef(null);
  const [userHasScrolledUp, setUserHasScrolledUp] = useState(false);

  const formatMessageTime = (dateString) => {
    const date = new Date(dateString);
    let hours = date.getHours();
    let minutes = date.getMinutes();
    const ampm = hours >= 12 ? 'م' : 'ص';
    hours = hours % 12;
    hours = hours ? hours : 12; // the hour '0' should be '12'
    minutes = minutes < 10 ? '0' + minutes : minutes;
    return `${hours}:${minutes} ${ampm}`;
  };

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    // If we are somewhat close to the bottom (within 50px), we consider it "at bottom"
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 50;
    setUserHasScrolledUp(!isAtBottom);
  };

  useEffect(() => {
    // Only auto-scroll down if the user hasn't explicitly scrolled up
    if (scrollRef.current && !userHasScrolledUp) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, userHasScrolledUp]);

  return (
    <div className="chat-messages" id="chat-messages" ref={scrollRef} onScroll={handleScroll}>
      {messages.length === 0 ? (
        <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
          لا توجد رسائل سابقة. ابدأ المحادثة الآن!
        </div>
      ) : (
        messages.map((msg, index) => {
          const isOut = msg.sender_id === currentUserId;
          const time = formatMessageTime(msg.created_at);
          
          return (
            <div key={msg.id || index} className={`message ${isOut ? 'msg-out' : 'msg-in'}`}>
              <div className="msg-content">{msg.content}</div>
              <div className="msg-footer" style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center', gap: '5px', marginTop: '0.3rem' }}>
                <span className="msg-time" style={{ margin: 0 }}>{time}</span>
                {isOut && (
                  <span style={{ fontSize: '0.7rem', color: msg.read ? '#34B7F1' : 'rgba(255,255,255,0.6)' }} title={msg.read ? "مقروءة" : "مرسلة"}>
                    {/* Fake single/double tick reading state based on simple logic for demo (all read if received usually or wait for presence) */}
                    {/* For true accuracy we'd need a 'read' database column. Since it doesn't exist, we will use double checks (delivered) as standard WhatsApp UX */}
                    <i className="fa-solid fa-check-double"></i>
                  </span>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
