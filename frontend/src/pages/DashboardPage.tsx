import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import TabNav, { type Tab } from '../components/TabNav';
import PatientTable from '../components/PatientTable';
import AddPatientForm from '../components/AddPatientForm';
import ImportCsv from '../components/ImportCsv';
import Profile from '../components/Profile';
import UserList from '../components/UserList';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<Tab>(
    user?.role?.name === 'admin' ? 'users' : 'patients',
  );

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="dashboard">
      <header className="topbar">
        <span className="topbar-title">Neurocyte</span>
        <div className="topbar-right">
          <span className="topbar-user">{user?.email}</span>
          <ThemeToggle />
          <button className="btn btn-sm" onClick={handleLogout}>Sign out</button>
        </div>
      </header>

      <TabNav active={activeTab} onChange={setActiveTab} role={user?.role?.name} />

      <main className="content">
        {activeTab === 'patients' && <PatientTable role={user?.role?.name} />}
        {activeTab === 'add-patient' && <AddPatientForm />}
        {activeTab === 'import-csv' && <ImportCsv />}
        {activeTab === 'profile' && <Profile />}
        {activeTab === 'users' && user?.role?.name === 'admin' && <UserList currentUserId={user?.id} />}
      </main>
    </div>
  );
}