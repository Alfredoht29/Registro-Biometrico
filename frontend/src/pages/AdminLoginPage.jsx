import React, { useState, useEffect } from 'react';
import { Lock, User, KeyRound, ShieldAlert, CheckCircle2, ArrowLeft } from 'lucide-react';
import { api } from '../services/api';

export default function AdminLoginPage({ onLoginSuccess, sessionExpiredMsg }) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState(sessionExpiredMsg || null);

  useEffect(() => {
    if (sessionExpiredMsg) {
      setErrorMessage(sessionExpiredMsg);
    }
  }, [sessionExpiredMsg]);

  // Estados del Modal / Modo Recuperación
  const [isRecoverMode, setIsRecoverMode] = useState(false);
  const [recoverUser, setRecoverUser] = useState('admin');
  const [masterPassword, setMasterPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [recoverSuccess, setRecoverSuccess] = useState(null);
  const [recoverLoading, setRecoverLoading] = useState(false);
  const [recoverError, setRecoverError] = useState(null);

  // Estados de Cambio de Contraseña Obligatorio (Primer Login)
  const [mustChangeMode, setMustChangeMode] = useState(false);
  const [tempChangeToken, setTempChangeToken] = useState(null);
  const [pendingAdminUser, setPendingAdminUser] = useState('');
  const [forceNewPassword, setForceNewPassword] = useState('');
  const [forceConfirmPassword, setForceConfirmPassword] = useState('');
  const [changeLoading, setChangeLoading] = useState(false);
  const [changeError, setChangeError] = useState(null);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage(null);
    setLoading(true);

    try {
      const data = await api.login(username, password);
      if (data.require_password_change) {
        setTempChangeToken(data.access_token);
        setPendingAdminUser(data.username);
        setForceNewPassword('');
        setForceConfirmPassword('');
        setChangeError(null);
        setMustChangeMode(true);
        return;
      }
      localStorage.setItem('admin_token', data.access_token);
      localStorage.setItem('admin_user', data.username);
      if (onLoginSuccess) {
        onLoginSuccess(data.username);
      }
    } catch (err) {
      setErrorMessage(err.message || 'Credenciales inválidas');
    } finally {
      setLoading(false);
    }
  };

  const handleForceChangeSubmit = async (e) => {
    e.preventDefault();
    setChangeError(null);
    if (forceNewPassword.length < 6) {
      setChangeError('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (forceNewPassword !== forceConfirmPassword) {
      setChangeError('Las contraseñas no coinciden. Verifica e intenta de nuevo.');
      return;
    }
    setChangeLoading(true);
    try {
      const data = await api.changePassword(forceNewPassword, tempChangeToken);
      localStorage.setItem('admin_token', data.access_token);
      localStorage.setItem('admin_user', data.username);
      setMustChangeMode(false);
      setTempChangeToken(null);
      if (onLoginSuccess) {
        onLoginSuccess(data.username);
      }
    } catch (err) {
      setChangeError(err.message || 'No se pudo actualizar la contraseña.');
    } finally {
      setChangeLoading(false);
    }
  };

  const handleRecoverSubmit = async (e) => {
    e.preventDefault();
    setRecoverError(null);
    setRecoverSuccess(null);
    setRecoverLoading(true);

    try {
      const data = await api.recoverPassword(recoverUser, masterPassword, newPassword);
      setRecoverSuccess(data.message || 'Contraseña restablecida con éxito.');
      setTimeout(() => {
        setIsRecoverMode(false);
        setPassword(newPassword);
        setUsername(recoverUser);
      }, 2500);
    } catch (err) {
      setRecoverError(err.message || 'Error en la recuperación con clave maestra.');
    } finally {
      setRecoverLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 font-sans select-none">
      <div className="w-full max-w-md bg-slate-800 border border-slate-700 rounded-2xl shadow-2xl p-6 sm:p-8">
        {/* Cabecera del Panel */}
        <div className="text-center mb-6">
          <div className="inline-flex p-3 bg-blue-600/20 text-blue-400 rounded-2xl border border-blue-500/30 mb-3">
            <Lock className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Panel Administrativo
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Control de Asistencia Biométrico On-Premise
          </p>
        </div>

        {mustChangeMode ? (
          /* Pantalla de Cambio de Contraseña Obligatorio */
          <form onSubmit={handleForceChangeSubmit} className="space-y-4">
            <div className="p-3 bg-amber-500/15 border border-amber-500/40 text-amber-200 rounded-xl text-xs">
              <p className="font-bold text-amber-300 mb-0.5">
                Cambio de contraseña obligatorio
              </p>
              <p className="opacity-90">
                Hola <strong>{pendingAdminUser}</strong>, estás usando una contraseña temporal. Define una nueva contraseña personal antes de ingresar al panel.
              </p>
            </div>

            {changeError && (
              <div className="p-3 bg-rose-500/20 border border-rose-500/40 text-rose-300 rounded-xl text-xs flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{changeError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Nueva Contraseña *
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={forceNewPassword}
                  onChange={(e) => setForceNewPassword(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Mínimo 6 caracteres"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Confirmar Nueva Contraseña *
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={forceConfirmPassword}
                  onChange={(e) => setForceConfirmPassword(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Repite la nueva contraseña"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={changeLoading}
              className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl transition shadow-lg flex items-center justify-center gap-2 text-sm disabled:opacity-50"
            >
              {changeLoading ? 'Actualizando...' : 'Guardar Contraseña y Entrar'}
            </button>

            <button
              type="button"
              onClick={() => {
                setMustChangeMode(false);
                setTempChangeToken(null);
                setPassword('');
              }}
              className="w-full text-center text-xs text-slate-400 hover:text-white pt-1 block"
            >
              Cancelar y volver al login
            </button>
          </form>
        ) : !isRecoverMode ? (
          /* Formulario de Login Tradicional */
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            {errorMessage && (
              <div className="p-3 bg-rose-500/20 border border-rose-500/40 text-rose-300 rounded-xl text-xs flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Usuario Administrador
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="ej. admin"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Contraseña
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="••••••••"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl transition shadow-lg flex items-center justify-center gap-2 text-sm disabled:opacity-50"
            >
              {loading ? 'Validando...' : 'Iniciar Sesión'}
            </button>

            <div className="flex items-center justify-between pt-3 border-t border-slate-700 text-xs">
              <a
                href="/"
                className="text-slate-400 hover:text-white flex items-center gap-1 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Volver al Kiosko
              </a>
              <button
                type="button"
                onClick={() => setIsRecoverMode(true)}
                className="text-blue-400 hover:text-blue-300 font-medium underline"
              >
                ¿Olvidaste tu contraseña?
              </button>
            </div>
          </form>
        ) : (
          /* Formulario de Recuperación con Clave Maestra de Recuperación (.env) */
          <form onSubmit={handleRecoverSubmit} className="space-y-4">
            <div className="p-3 bg-amber-500/10 border border-amber-500/30 text-amber-300 rounded-xl text-xs">
              <p className="font-semibold mb-0.5">Recuperación Maestra On-Premise</p>
              <p className="opacity-90">
                Ingrese la clave maestra configurada en el servidor (ADMIN_MASTER_RECOVERY_PASSWORD del .env) para redefinir el acceso.
              </p>
            </div>

            {recoverError && (
              <div className="p-3 bg-rose-500/20 border border-rose-500/40 text-rose-300 rounded-xl text-xs flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{recoverError}</span>
              </div>
            )}

            {recoverSuccess && (
              <div className="p-3 bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 rounded-xl text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{recoverSuccess}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Usuario a Restablecer
              </label>
              <input
                type="text"
                required
                value={recoverUser}
                onChange={(e) => setRecoverUser(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Contraseña Maestra de Recuperación (.env)
              </label>
              <input
                type="password"
                required
                value={masterPassword}
                onChange={(e) => setMasterPassword(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                placeholder="Valor de ADMIN_MASTER_RECOVERY_PASSWORD"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Nueva Contraseña
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                placeholder="Mínimo 6 caracteres"
              />
            </div>

            <button
              type="submit"
              disabled={recoverLoading}
              className="w-full py-3 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-xl transition shadow-lg flex items-center justify-center gap-2 text-sm disabled:opacity-50"
            >
              {recoverLoading ? 'Restableciendo...' : 'Restablecer Acceso'}
            </button>

            <button
              type="button"
              onClick={() => setIsRecoverMode(false)}
              className="w-full text-center text-xs text-slate-400 hover:text-white pt-2 block"
            >
              Cancelar y Volver al Login
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
