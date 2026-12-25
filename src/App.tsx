import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { SATSSProvider } from './context/SATSSContext';
import { LandingPage } from './pages/LandingPage';
import { UserPortal } from './pages/UserPortal';
import { AdminPortal } from './pages/AdminPortal';
import { DriverPortal } from './pages/DriverPortal';

export const App: React.FC = () => {
  return (
    <SATSSProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/user" element={<UserPortal />} />
          <Route path="/admin" element={<AdminPortal />} />
          <Route path="/driver" element={<DriverPortal />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </SATSSProvider>
  );
};

export default App;
