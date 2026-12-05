import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import KioskPage from './pages/KioskPage';
import AdminLoginPage from './pages/AdminLoginPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import SuperAdminDashboardPage, { SuperAdminLoginPage } from './pages/SuperAdminPage';
import { isSuperAdminHost, getTokenStorageKey, getUserStorageKey } from './services/api';

export default function App() {
  const superAdminMode = isSuperAdminHost();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [sessionExpiredMsg, setSessionExpiredMsg] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem(getTokenStorageKey());
    if (token) {
      setIsAuthenticated(true);
    }
    setAuthChecking(false);

    const handleAuthExpired = (e) => {
      setIsAuthenticated(false);
      setSessionExpiredMsg(
        e.detail || 'Tu sesión administrativa ha expirado. Por favor inicia sesión nuevamente.'
      );
    };

    window.addEventListener('auth:expired', handleAuthExpired);
    return () => window.removeEventListener('auth:expired', handleAuthExpired);
  }, []);

  const handleLoginSuccess = () => {
    setSessionExpiredMsg(null);
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    localStorage.removeItem(getTokenStorageKey());
    localStorage.removeItem(getUserStorageKey());
    setSessionExpiredMsg(null);
    setIsAuthenticated(false);
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white">
        <div className="text-sm text-slate-400 animate-pulse font-mono">
          Iniciando plataforma biométrica...
        </div>
      </div>
    );
  }

  if (superAdminMode) {
    return (
      <BrowserRouter>
        <Routes>
          <Route
            path="/admin"
            element={
              isAuthenticated ? (
                <SuperAdminDashboardPage onLogout={handleLogout} />
              ) : (
                <SuperAdminLoginPage
                  onLoginSuccess={handleLoginSuccess}
                  sessionExpiredMsg={sessionExpiredMsg}
                />
              )
            }
          />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </BrowserRouter>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        {/* Ruta Raíz Pública: Kiosko de Marcaje sin Navbar con Logo Grande */}
        <Route path="/" element={<KioskPage />} />

        {/* Ruta /admin del Tenant: Login o Dashboard de la Empresa */}
        <Route
          path="/admin"
          element={
            isAuthenticated ? (
              <AdminDashboardPage onLogout={handleLogout} />
            ) : (
              <AdminLoginPage
                onLoginSuccess={handleLoginSuccess}
                sessionExpiredMsg={sessionExpiredMsg}
              />
            )
          }
        />

        {/* Redirección por defecto */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
