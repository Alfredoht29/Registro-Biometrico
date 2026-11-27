import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import KioskPage from './pages/KioskPage';
import AdminLoginPage from './pages/AdminLoginPage';
import AdminDashboardPage from './pages/AdminDashboardPage';

export default function App() {
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);

  const [sessionExpiredMsg, setSessionExpiredMsg] = useState(null);

  // Verificar si ya existe token válido en localStorage
  useEffect(() => {
    const token = localStorage.getItem('admin_token');
    if (token) {
      setIsAdminAuthenticated(true);
    }
    setAuthChecking(false);

    // Escuchar eventos de expiración de sesión (401)
    const handleAuthExpired = (e) => {
      setIsAdminAuthenticated(false);
      setSessionExpiredMsg(e.detail || 'Tu sesión administrativa ha expirado. Por favor inicia sesión nuevamente.');
    };

    window.addEventListener('auth:expired', handleAuthExpired);
    return () => window.removeEventListener('auth:expired', handleAuthExpired);
  }, []);

  const handleLoginSuccess = () => {
    setSessionExpiredMsg(null);
    setIsAdminAuthenticated(true);
  };

  const handleLogout = () => {
    localStorage.removeItem('admin_token');
    localStorage.removeItem('admin_user');
    setSessionExpiredMsg(null);
    setIsAdminAuthenticated(false);
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white">
        <div className="text-sm text-slate-400 animate-pulse font-mono">
          Iniciando sistema on-premise...
        </div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        {/* Ruta Raíz Pública: Kiosko de Marcaje sin Navbar con Logo Grande */}
        <Route path="/" element={<KioskPage />} />

        {/* Ruta /admin: Login si no está autenticado, o Dashboard si está autenticado */}
        <Route
          path="/admin"
          element={
            isAdminAuthenticated ? (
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
