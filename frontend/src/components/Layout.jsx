import React, { useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../App';

const NAV = [
  { to: '/dashboard', icon: '📊', label: 'Dashboard' },
  { to: '/customers', icon: '👥', label: 'Clients' },
  { to: '/stats', icon: '📈', label: 'Statistiques' },
  { to: '/pricing', icon: '💳', label: 'Abonnement' },
  { to: '/settings', icon: '⚙️', label: 'Paramètres' },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => { logout(); navigate('/login'); };

  const planColors = { trial: 'badge-gray', basic: 'badge-blue', pro: 'badge-green', business: 'badge-yellow', cancelled: 'badge-red' };

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      {/* Sidebar */}
      <aside style={{
        width: 240, background: '#1e293b', color: '#f8fafc',
        display: 'flex', flexDirection: 'column',
        position: 'fixed', top: 0, left: 0, bottom: 0, zIndex: 100,
        transform: sidebarOpen || window.innerWidth >= 768 ? 'translateX(0)' : 'translateX(-100%)',
        transition: 'transform .2s',
      }}>
        <div style={{ padding: '24px 20px 16px', borderBottom: '1px solid #334155' }}>
          <div style={{ fontSize: 20, fontWeight: 700, color: '#60a5fa' }}>ReviewPilot</div>
          <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>{user?.business_name}</div>
          <span className={`badge ${planColors[user?.plan] || 'badge-gray'}`} style={{ marginTop: 8, fontSize: 11 }}>
            Plan {user?.plan || 'trial'}
          </span>
        </div>

        <nav style={{ flex: 1, padding: '12px 0' }}>
          {NAV.map(({ to, icon, label }) => (
            <NavLink
              key={to} to={to}
              style={({ isActive }) => ({
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '10px 20px', fontSize: 14, fontWeight: 500,
                color: isActive ? '#60a5fa' : '#cbd5e1',
                background: isActive ? 'rgba(96,165,250,.1)' : 'transparent',
                borderLeft: isActive ? '3px solid #60a5fa' : '3px solid transparent',
                transition: 'all .15s',
              })}
            >
              <span>{icon}</span> {label}
            </NavLink>
          ))}
        </nav>

        <div style={{ padding: '16px 20px', borderTop: '1px solid #334155' }}>
          <div style={{ fontSize: 13, color: '#94a3b8', marginBottom: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {user?.email}
          </div>
          <button onClick={handleLogout} className="btn btn-ghost btn-sm" style={{ color: '#f87171', borderColor: '#334155', width: '100%', justifyContent: 'center' }}>
            Déconnexion
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main style={{ flex: 1, marginLeft: 240, padding: '32px', minHeight: '100vh', maxWidth: 'calc(100vw - 240px)' }}>
        <Outlet />
      </main>
    </div>
  );
}
