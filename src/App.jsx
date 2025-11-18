import React, { useState, useEffect } from 'react';
import { LoginPage } from './components/auth/LoginPage';
import { AppointmentPage } from './components/appointment/AppointmentPage';
import { AdminPage } from './components/admin/AdminPage';
import { PersonalCabinetPage } from './components/profile/PersonalCabinetPage';
import { useSession } from './hooks/useSession';
import { AuthService } from './services/auth.service';

const App = () => {
  const { session, login, logout, updateSessionUser } = useSession();
  const [currentPage, setCurrentPage] = useState('appointment');

  useEffect(() => {
    AuthService.initDemoUsers();
    loadApiKey();
  }, []);

  const loadApiKey = () => {
    const savedKey = localStorage.getItem('apiKey');
    if (savedKey) {
      // API key is already loaded in config
    }
  };

  const handleNavigateToAdmin = () => {
    setCurrentPage('admin');
  };

  const handleBackToAppointment = () => {
    setCurrentPage('appointment');
  };

  const handleNavigateToCabinet = () => {
    setCurrentPage('cabinet');
  };

  const handleLogout = () => {
    logout();
    setCurrentPage('appointment');
  };

  if (!session) {
    return <LoginPage onLogin={login} />;
  }

  if (currentPage === 'admin' && session.user.role === 'admin') {
    return (
      <AdminPage
        session={session}
        onBack={handleBackToAppointment}
        onUpdateSessionUser={updateSessionUser}
      />
    );
  }

  if (currentPage === 'cabinet') {
    return (
      <PersonalCabinetPage
        session={session}
        onBack={handleBackToAppointment}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <AppointmentPage
      session={session}
      onLogout={handleLogout}
      onNavigateToAdmin={handleNavigateToAdmin}
      onNavigateToCabinet={handleNavigateToCabinet}
    />
  );
};

export default App;
