import React, { useState, useEffect } from 'react';
import './App.css';
import Dashboard from './pages/Dashboard';
import SettlementsPage from './pages/SettlementsPage';
import JobsPage from './pages/JobsPage';
import NotificationsPage from './pages/NotificationsPage';
import UploadPage from './pages/UploadPage';
import { Menu, X } from 'lucide-react';

function App() {
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const pages = {
    dashboard: { label: 'Dashboard', component: Dashboard },
    upload: { label: 'Upload Settlements', component: UploadPage },
    settlements: { label: 'Settlements', component: SettlementsPage },
    jobs: { label: 'Jobs', component: JobsPage },
    notifications: { label: 'Notifications', component: NotificationsPage }
  };

  const CurrentComponent = pages[currentPage].component;

  return (
    <div className="app">
      <nav className="navbar">
        <div className="navbar-brand">
          <h1>Courier Settlement System</h1>
        </div>
        <button
          className="sidebar-toggle"
          onClick={() => setSidebarOpen(!sidebarOpen)}
        >
          {sidebarOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </nav>

      <div className="main-container">
        <aside className={`sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
          <nav className="menu">
            {Object.entries(pages).map(([key, page]) => (
              <button
                key={key}
                className={`menu-item ${currentPage === key ? 'active' : ''}`}
                onClick={() => {
                  setCurrentPage(key);
                }}
              >
                {page.label}
              </button>
            ))}
          </nav>
        </aside>

        <main className="content">
          <CurrentComponent />
        </main>
      </div>
    </div>
  );
}

export default App;
