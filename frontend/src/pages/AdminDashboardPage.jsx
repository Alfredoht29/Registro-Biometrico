import React, { useState, useEffect } from 'react';
import {
  Users,
  ClipboardList,
  Sliders,
  LogOut,
  Building2,
  Calendar,
  Filter,
  CheckCircle2,
  XCircle,
  Plus,
  UserX,
  Search,
  ExternalLink,
  MapPin,
  RefreshCw,
  Camera
} from 'lucide-react';
import { api } from '../services/api';
import CameraCapture from '../components/CameraCapture';

export default function AdminDashboardPage({ onLogout }) {
  const [activeSection, setActiveSection] = useState('attendance'); // 'attendance', 'employees', 'whitelabel'
  const [tenantConfig, setTenantConfig] = useState({
    company_name: 'Acme Corp On-Premise',
    logo_url: '',
    primary_color: '#2563eb',
  });

  // Datos
  const [attendanceLogs, setAttendanceLogs] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [loadingEmployees, setLoadingEmployees] = useState(false);

  // Filtros de Asistencia
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [searchEmployee, setSearchEmployee] = useState('');

  // Modales Empleados
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDismissModal, setShowDismissModal] = useState(false);
  const [selectedEmpForDismiss, setSelectedEmpForDismiss] = useState(null);
  const [dismissReason, setDismissReason] = useState('');

  // Formulario Nuevo Empleado
  const [newCode, setNewCode] = useState('');
  const [newFirstName, setNewFirstName] = useState('');
  const [newLastName, setNewLastName] = useState('');
  const [capturedPhotoBase64, setCapturedPhotoBase64] = useState(null);
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState(null);

  // Formulario Whitelabel
  const [companyNameInput, setCompanyNameInput] = useState('');
  const [logoUrlInput, setLogoUrlInput] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);
  const [configSuccess, setConfigSuccess] = useState(null);

  // Carga inicial
  useEffect(() => {
    loadTenantConfig();
    loadAttendanceLogs();
    loadEmployees();
  }, []);

  const loadTenantConfig = async () => {
    try {
      const cfg = await api.getConfig();
      if (cfg) {
        setTenantConfig(cfg);
        setCompanyNameInput(cfg.company_name);
        setLogoUrlInput(cfg.logo_url || '');
      }
    } catch (e) {
      console.warn('Error cargando config:', e);
    }
  };

  const loadAttendanceLogs = async () => {
    setLoadingLogs(true);
    try {
      const logs = await api.getAttendanceLogs(150);
      setAttendanceLogs(logs);
    } catch (e) {
      console.error('Error cargando asistencias:', e);
    } finally {
      setLoadingLogs(false);
    }
  };

  const loadEmployees = async () => {
    setLoadingEmployees(true);
    try {
      const emps = await api.getEmployees(true);
      setEmployees(emps);
    } catch (e) {
      console.error('Error cargando empleados:', e);
    } finally {
      setLoadingEmployees(false);
    }
  };

  const handleCreateEmployee = async (e) => {
    e.preventDefault();
    if (!capturedPhotoBase64) {
      setCreateError('Debe capturar o subir la fotografía de referencia del colaborador.');
      return;
    }
    setCreateLoading(true);
    setCreateError(null);

    try {
      await api.createEmployee({
        employee_code: newCode.trim(),
        first_name: newFirstName.trim(),
        last_name: newLastName.trim(),
        image_base64: capturedPhotoBase64,
      });

      setShowCreateModal(false);
      setNewCode('');
      setNewFirstName('');
      setNewLastName('');
      setCapturedPhotoBase64(null);
      await loadEmployees();
    } catch (err) {
      setCreateError(err.message || 'Error al enrolar empleado');
    } finally {
      setCreateLoading(false);
    }
  };

  const handleDismissEmployee = async (e) => {
    e.preventDefault();
    if (!selectedEmpForDismiss || !dismissReason.trim()) return;

    try {
      await api.dismissEmployee(selectedEmpForDismiss.id, dismissReason.trim());
      setShowDismissModal(false);
      setSelectedEmpForDismiss(null);
      setDismissReason('');
      await loadEmployees();
    } catch (err) {
      alert(err.message || 'Error dando de baja al empleado');
    }
  };

  const handleSaveWhitelabel = async (e) => {
    e.preventDefault();
    setSavingConfig(true);
    setConfigSuccess(null);

    try {
      const updated = await api.updateConfig({
        company_name: companyNameInput.trim(),
        logo_url: logoUrlInput.trim(),
      });
      setTenantConfig(updated);
      setConfigSuccess('Configuración de personalización guardada correctamente.');
      setTimeout(() => setConfigSuccess(null), 3000);
    } catch (err) {
      alert(err.message || 'Error al actualizar whitelabel');
    } finally {
      setSavingConfig(false);
    }
  };

  // Filtrado de registros de asistencia
  const filteredLogs = attendanceLogs.filter((log) => {
    const matchesStatus = filterStatus === 'ALL' || log.status === filterStatus;
    const matchesSearch =
      !searchEmployee ||
      (log.employee_name && log.employee_name.toLowerCase().includes(searchEmployee.toLowerCase())) ||
      (log.employee_code && log.employee_code.toLowerCase().includes(searchEmployee.toLowerCase()));
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans text-slate-800">
      {/* 1. Navbar Administrativo Superior */}
      <nav className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-30 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {tenantConfig.logo_url ? (
              <img
                src={tenantConfig.logo_url}
                alt={tenantConfig.company_name}
                className="h-9 w-auto max-w-[140px] object-contain rounded bg-white/10 p-1"
                onError={(e) => {
                  e.target.style.display = 'none';
                }}
              />
            ) : (
              <Building2 className="w-7 h-7 text-blue-400" />
            )}
            <div>
              <span className="font-bold text-base sm:text-lg tracking-tight block">
                {tenantConfig.company_name}
              </span>
              <span className="text-[10px] sm:text-xs text-slate-400 block -mt-1 font-mono">
                Panel de Administración On-Premise
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            <a
              href="/"
              target="_blank"
              rel="noreferrer"
              className="text-xs text-slate-300 hover:text-white flex items-center gap-1 bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-700 transition"
              title="Abrir Kiosko en otra pestaña"
            >
              <span>Abrir Kiosko</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <button
              onClick={onLogout}
              className="flex items-center gap-1.5 text-xs font-semibold bg-rose-600/90 hover:bg-rose-500 text-white px-3 py-1.5 rounded-lg transition shadow"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Cerrar Sesión</span>
            </button>
          </div>
        </div>
      </nav>

      {/* 2. Cuerpo del Dashboard: Sidebar de Navegación + Contenido */}
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1 flex flex-col md:flex-row gap-6">
        {/* Sidebar */}
        <aside className="w-full md:w-64 shrink-0 space-y-1">
          <button
            onClick={() => setActiveSection('attendance')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-semibold text-sm transition text-left ${
              activeSection === 'attendance'
                ? 'bg-blue-600 text-white shadow-md'
                : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-200'
            }`}
          >
            <ClipboardList className="w-5 h-5" />
            <span>Registros de Asistencia</span>
          </button>

          <button
            onClick={() => setActiveSection('employees')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-semibold text-sm transition text-left ${
              activeSection === 'employees'
                ? 'bg-blue-600 text-white shadow-md'
                : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-200'
            }`}
          >
            <Users className="w-5 h-5" />
            <span>Colaboradores y Bajas</span>
          </button>

          <button
            onClick={() => setActiveSection('whitelabel')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-semibold text-sm transition text-left ${
              activeSection === 'whitelabel'
                ? 'bg-blue-600 text-white shadow-md'
                : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-200'
            }`}
          >
            <Sliders className="w-5 h-5" />
            <span>Configuración Whitelabel</span>
          </button>
        </aside>

        {/* Contenido Principal */}
        <main className="flex-1 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm min-h-[500px]">
          {/* SECCIÓN 1: REGISTROS DE ASISTENCIA */}
          {activeSection === 'attendance' && (
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    Historial de Asistencia y Marcaje
                  </h2>
                  <p className="text-xs text-slate-500">
                    Entradas y salidas registradas con geolocalización en texto plano
                  </p>
                </div>
                <button
                  onClick={loadAttendanceLogs}
                  disabled={loadingLogs}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition self-start sm:self-auto"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
                  <span>Actualizar</span>
                </button>
              </div>

              {/* Filtros */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={searchEmployee}
                    onChange={(e) => setSearchEmployee(e.target.value)}
                    placeholder="Buscar por colaborador o código..."
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <Filter className="w-4 h-4 text-slate-400" />
                  <select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                    className="flex-1 py-2 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="ALL">Todos los tipos (Entradas y Salidas)</option>
                    <option value="IN">Solo Entradas (IN)</option>
                    <option value="OUT">Solo Salidas (OUT)</option>
                  </select>
                </div>
              </div>

              {/* Tabla de Asistencia */}
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4">Fecha y Hora</th>
                      <th className="py-3 px-4">Colaborador</th>
                      <th className="py-3 px-4">Tipo</th>
                      <th className="py-3 px-4">Dirección / Ubicación Resuelta</th>
                      <th className="py-3 px-4">Similitud</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loadingLogs ? (
                      <tr>
                        <td colSpan="5" className="py-8 text-center text-slate-400">
                          Cargando registros...
                        </td>
                      </tr>
                    ) : filteredLogs.length === 0 ? (
                      <tr>
                        <td colSpan="5" className="py-8 text-center text-slate-400">
                          No se encontraron registros de asistencia coincidentes.
                        </td>
                      </tr>
                    ) : (
                      filteredLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/80 transition">
                          <td className="py-3 px-4 font-mono text-xs text-slate-600">
                            {new Date(log.timestamp).toLocaleString()}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">
                              {log.employee_name || 'Desconocido'}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400">
                              {log.employee_code}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                log.status === 'IN'
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                  : 'bg-amber-100 text-amber-800 border border-amber-200'
                              }`}
                            >
                              {log.status === 'IN' ? 'Entrada' : 'Salida'}
                            </span>
                          </td>
                          <td className="py-3 px-4 max-w-xs text-slate-600 text-xs">
                            <div className="flex items-start gap-1">
                              <MapPin className="w-3.5 h-3.5 text-blue-500 shrink-0 mt-0.5" />
                              <span className="truncate" title={log.location_address}>
                                {log.location_address}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-slate-500">
                            {log.similarity_score ? `${(log.similarity_score * 100).toFixed(1)}%` : 'N/A'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SECCIÓN 2: EMPLEADOS Y BAJAS */}
          {activeSection === 'employees' && (
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    Gestión de Colaboradores y Bajas
                  </h2>
                  <p className="text-xs text-slate-500">
                    Enrolamiento biométrico con compresión y gestión de motivos de baja
                  </p>
                </div>
                <button
                  onClick={() => setShowCreateModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl text-xs sm:text-sm shadow-md transition self-start sm:self-auto"
                >
                  <Plus className="w-4 h-4" />
                  <span>Enrolar Nuevo Colaborador</span>
                </button>
              </div>

              {/* Grid de Empleados */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {loadingEmployees ? (
                  <p className="text-sm text-slate-400 col-span-3 text-center py-8">
                    Cargando colaboradores...
                  </p>
                ) : employees.length === 0 ? (
                  <p className="text-sm text-slate-400 col-span-3 text-center py-8">
                    No hay colaboradores dados de alta.
                  </p>
                ) : (
                  employees.map((emp) => (
                    <div
                      key={emp.id}
                      className={`border rounded-2xl p-4 flex flex-col justify-between transition ${
                        emp.is_active
                          ? 'bg-white border-slate-200 shadow-sm'
                          : 'bg-slate-50 border-slate-200 opacity-75'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <img
                          src={`/storage/${emp.face_image_path}`}
                          alt={emp.full_name}
                          className="w-16 h-16 rounded-xl object-cover border border-slate-200 bg-slate-100"
                          onError={(e) => {
                            e.target.src =
                              'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80';
                          }}
                        />
                        <div className="flex-1 min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 truncate">
                            {emp.full_name}
                          </h3>
                          <p className="text-xs font-mono text-slate-400">
                            Código: {emp.employee_code}
                          </p>
                          <span
                            className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                              emp.is_active
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {emp.is_active ? 'Activo' : 'Dado de Baja'}
                          </span>
                        </div>
                      </div>

                      {/* Motivo de baja si aplica */}
                      {!emp.is_active && emp.dismissal_reason && (
                        <div className="mt-3 p-2 bg-rose-50 border border-rose-100 rounded-lg text-[11px] text-rose-700">
                          <span className="font-semibold block">Motivo de Baja:</span>
                          <span className="line-clamp-2">{emp.dismissal_reason}</span>
                          {emp.dismissed_at && (
                            <span className="text-[10px] text-rose-500 block mt-1 font-mono">
                              Fecha: {new Date(emp.dismissed_at).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Botón de dar de baja */}
                      {emp.is_active && (
                        <div className="mt-4 pt-3 border-t border-slate-100">
                          <button
                            onClick={() => {
                              setSelectedEmpForDismiss(emp);
                              setShowDismissModal(true);
                            }}
                            className="w-full py-1.5 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-lg transition flex items-center justify-center gap-1.5"
                          >
                            <UserX className="w-3.5 h-3.5" />
                            <span>Dar de Baja</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* SECCIÓN 3: CONFIGURACIÓN WHITELABEL */}
          {activeSection === 'whitelabel' && (
            <div className="max-w-2xl">
              <div className="mb-6 pb-4 border-b border-slate-100">
                <h2 className="text-xl font-bold text-slate-900">
                  Personalización Corporativa (Whitelabel)
                </h2>
                <p className="text-xs text-slate-500">
                  Modifica en vivo el nombre y logo de tu empresa visible en el kiosko y panel
                </p>
              </div>

              {configSuccess && (
                <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{configSuccess}</span>
                </div>
              )}

              <form onSubmit={handleSaveWhitelabel} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombre de la Empresa o Institución
                  </label>
                  <input
                    type="text"
                    required
                    value={companyNameInput}
                    onChange={(e) => setCompanyNameInput(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Ej. Acme Logistics On-Premise"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    URL Directa de Logo Corporativo (PNG/SVG/JPG)
                  </label>
                  <input
                    type="url"
                    value={logoUrlInput}
                    onChange={(e) => setLogoUrlInput(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="https://tu-servidor-local/logo.png"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Este logo se desplegará en tamaño prominente (h-24 a h-32) en la pantalla del kiosko.
                  </p>
                </div>

                {logoUrlInput && (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                    <span className="text-xs font-semibold text-slate-600 block mb-2">
                      Vista previa del Logo:
                    </span>
                    <img
                      src={logoUrlInput}
                      alt="Vista previa"
                      className="h-24 object-contain mx-auto"
                      onError={(e) => {
                        e.target.style.display = 'none';
                      }}
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={savingConfig}
                  className="py-2.5 px-6 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl transition shadow text-xs sm:text-sm disabled:opacity-50"
                >
                  {savingConfig ? 'Guardando...' : 'Guardar Cambios Whitelabel'}
                </button>
              </form>
            </div>
          )}
        </main>
      </div>

      {/* MODAL: ALTA DE NUEVO EMPLEADO */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-fade-in max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-slate-900 mb-1">
              Enrolar Nuevo Colaborador
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Capture la fotografía frontal de referencia para extraer el embedding facial.
            </p>

            {createError && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateEmployee} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Código de Empleado / Nómina *
                </label>
                <input
                  type="text"
                  required
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-blue-500"
                  placeholder="ej. EMP-1001"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombres *
                  </label>
                  <input
                    type="text"
                    required
                    value={newFirstName}
                    onChange={(e) => setNewFirstName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Apellidos *
                  </label>
                  <input
                    type="text"
                    required
                    value={newLastName}
                    onChange={(e) => setNewLastName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Captura de Foto para Enrolamiento */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Fotografía de Referencia Biometría *
                </label>
                <div className="border border-dashed border-slate-300 rounded-xl p-3 bg-slate-50">
                  {capturedPhotoBase64 ? (
                    <div className="text-center">
                      <img
                        src={capturedPhotoBase64}
                        alt="Capturada"
                        className="w-32 h-32 object-cover rounded-xl mx-auto mb-2 border border-slate-200 shadow"
                      />
                      <button
                        type="button"
                        onClick={() => setCapturedPhotoBase64(null)}
                        className="text-xs text-rose-600 font-semibold hover:underline"
                      >
                        Tomar otra foto
                      </button>
                    </div>
                  ) : (
                    <div className="w-full">
                      <CameraCapture
                        onCapture={(base64) => setCapturedPhotoBase64(base64)}
                        isLoading={false}
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={createLoading}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl transition shadow disabled:opacity-50"
                >
                  {createLoading ? 'Procesando Biometría...' : 'Guardar y Enrolar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DAR DE BAJA EMPLEADO */}
      {showDismissModal && selectedEmpForDismiss && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-fade-in">
            <h3 className="text-lg font-bold text-slate-900 mb-1">
              Baja de Colaborador
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Está a punto de dar de baja a{' '}
              <strong className="text-slate-800">{selectedEmpForDismiss.full_name}</strong>{' '}
              ({selectedEmpForDismiss.employee_code}). No podrá marcar asistencia a partir de este momento.
            </p>

            <form onSubmit={handleDismissEmployee} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Motivo de la Baja Laboral *
                </label>
                <textarea
                  required
                  rows={3}
                  value={dismissReason}
                  onChange={(e) => setDismissReason(e.target.value)}
                  placeholder="Especifique el motivo de despido, renuncia o término de contrato..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowDismissModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl transition shadow"
                >
                  Confirmar Baja
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
