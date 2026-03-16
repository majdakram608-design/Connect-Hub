import { useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useNavigate, Link } from 'react-router-dom';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    
    if (error) {
      setError(error.message);
      setLoading(false);
    } else {
      navigate('/dashboard');
    }
  };

  return (
    <div className="page flex-center active" id="auth-page">
      <div className="glass-card auth-card">
        <div className="auth-header">
          <h2><i className="fa-solid fa-earth-americas"></i> ConnectHub</h2>
          <p id="auth-subtitle">مرحباً بك مجدداً. الرجاء تسجيل الدخول.</p>
        </div>
        
        <form onSubmit={handleLogin} id="auth-form">
          <div className="input-group">
            <i className="fa-solid fa-envelope"></i>
            <input 
              type="email" 
              placeholder="البريد الإلكتروني" 
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required 
            />
          </div>
          <div className="input-group">
            <i className="fa-solid fa-lock"></i>
            <input 
              type="password" 
              placeholder="كلمة المرور" 
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required 
            />
          </div>
          
          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? 'الرجاء الانتظار...' : 'تسجيل الدخول'}
          </button>
          
          <div className="auth-toggle">
            <span>ليس لديك حساب؟</span>
            <Link to="/signup">إنشاء حساب جديد</Link>
          </div>
          
          {error && <div className="error-msg">{error}</div>}
        </form>
      </div>
    </div>
  );
}
