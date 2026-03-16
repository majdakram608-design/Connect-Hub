import { useState, useRef, useEffect } from 'react';
import { supabase } from '../lib/supabaseClient';

export default function MessageInput({ senderId, receiverId, onTyping }) {
  const [content, setContent] = useState('');
  const [sending, setSending] = useState(false);
  const inputRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!content.trim() || sending) return;

    setSending(true);
    // When sending, clear typing status immediately
    if (onTyping) onTyping(false);
    
    // Add 'sent' status initially for read receipts
    const { error } = await supabase
      .from('messages')
      .insert({ sender_id: senderId, receiver_id: receiverId, content: content.trim() });
    
    if (!error) {
      setContent('');
      if (inputRef.current) inputRef.current.focus();
    }
    setSending(false);
  };

  const handleInputChange = (e) => {
    setContent(e.target.value);
    
    if (onTyping) {
      onTyping(true);
      
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      
      typingTimeoutRef.current = setTimeout(() => {
        onTyping(false);
      }, 2000);
    }
  };

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, []);

  return (
    <div className="chat-input-area" dir="ltr">
      <form id="message-form" onSubmit={handleSend} style={{ backgroundColor: 'rgba(30, 41, 59, 0.8)', padding: '0.5rem', borderRadius: '30px' }}>
        <input 
          ref={inputRef}
          type="text" 
          id="message-input"
          placeholder="اكتب رسالة..." 
          value={content}
          onChange={handleInputChange}
          autoComplete="off"
          dir="rtl"
          style={{ background: 'transparent', border: 'none', boxShadow: 'none' }}
        />
        <button type="submit" className="btn-send" disabled={sending || !content.trim()}>
          <i className="fa-solid fa-paper-plane"></i>
        </button>
      </form>
    </div>
  );
}
