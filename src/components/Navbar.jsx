import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';
import { LogOut, Globe2 } from 'lucide-react';

export default function Navbar({ session }) {
  const navigate = useNavigate();

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/login');
  };

  return (
    <nav className="navbar">
      <Link to="/dashboard" className="navbar-brand">
        <Globe2 size={24} />
        ConnectHub
      </Link>

      <div className="navbar-user">
        <span className="text-muted">{session.user.email}</span>
        <button onClick={handleLogout} className="text-danger" title="Logout">
          <LogOut size={20} />
        </button>
      </div>
    </nav>
  );
}
