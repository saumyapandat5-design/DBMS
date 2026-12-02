import React, { useEffect, useState } from 'react';
import {
  Award,
  Building2,
  Database,
  FolderOpen,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  PlusCircle,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiFetch, getToken, setToken } from './api';
import AuthScreen from './components/AuthScreen';
import StudentPortal from './components/StudentPortal';
import RecruiterPortal from './components/RecruiterPortal';
import TpoPortal from './components/TpoPortal';
import FileStorageView from './components/FileStorageView';
import DbmsLab from './components/DbmsLab';

const NAV_BY_ROLE = {
  student: [
    { id: 'dashboard', label: 'Eligible Drives', icon: LayoutDashboard },
    { id: 'applications', label: 'My Applications & Offers', icon: Award },
    { id: 'profile', label: 'Academic Profile', icon: UserCheck },
    { id: 'files', label: 'File Storage Vault', icon: FolderOpen },
    { id: 'dbms', label: 'DBMS SQL Inspector', icon: Database },
  ],
  recruiter: [
    { id: 'dashboard', label: 'Drives & Applicants', icon: LayoutDashboard },
    { id: 'create-drive', label: 'Post New Drive', icon: PlusCircle },
    { id: 'files', label: 'File Storage Vault', icon: FolderOpen },
    { id: 'dbms', label: 'DBMS SQL Inspector', icon: Database },
  ],
  tpo: [
    { id: 'dashboard', label: 'Placement Analytics', icon: LayoutDashboard },
    { id: 'companies', label: 'Companies & Verification', icon: Building2 },
    { id: 'students', label: 'Student Directory', icon: Users },
    { id: 'files', label: 'File Storage Vault', icon: FolderOpen },
    { id: 'dbms', label: 'DBMS SQL Inspector', icon: Database },
  ],
};

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState('dashboard');

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }
    apiFetch('/api/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => setToken(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  function handleLogout() {
    setToken(null);
    setUser(null);
    setActiveTab('dashboard');
  }

  if (checkingAuth) {
    return (
      <div style={{ display: 'flex', minHeight: '100vh', alignItems: 'center', justifyContent: 'center' }}>
        Loading PlaceSmart DBMS...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        onAuthenticated={(u) => {
          setUser(u);
          setActiveTab('dashboard');
        }}
      />
    );
  }

  const navItems = NAV_BY_ROLE[user.role] || [];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <GraduationCap size={20} />
          </div>
          <div>
            <h1>PlaceSmart</h1>
            <span>DBMS Capstone Portal</span>
          </div>
        </div>

        <nav className="nav-list">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={`nav-btn ${activeTab === item.id ? 'active' : ''}`}
                onClick={() => setActiveTab(item.id)}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="user-chip">
            <strong>{user.full_name}</strong>
            <small>{user.role} portal</small>
          </div>
          <button className="nav-btn" style={{ width: '100%' }} onClick={handleLogout}>
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <main className="main-content">
        {activeTab === 'files' ? (
          <FileStorageView user={user} />
        ) : activeTab === 'dbms' ? (
          <DbmsLab />
        ) : user.role === 'student' ? (
          <StudentPortal activeTab={activeTab} />
        ) : user.role === 'recruiter' ? (
          <RecruiterPortal activeTab={activeTab} />
        ) : (
          <TpoPortal activeTab={activeTab} />
        )}
      </main>
    </div>
  );
}
