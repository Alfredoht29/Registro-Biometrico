import React, { useState, useEffect, useRef } from 'react';
import {
  Users,
  ClipboardList,
  Sliders,
  LogOut,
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
  Camera,
  Upload,
  FileText,
  FileSpreadsheet,
  Lock,
  ChevronDown,
  Check
} from 'lucide-react';
import { api } from '../services/api';
import CameraCapture from '../components/CameraCapture';
import DefaultLogo from '../components/DefaultLogo';

/**
 * Componente Select personalizado acorde al sistema de diseño (reemplaza el <select> nativo del SO).
 */
function SystemSelect({
  value,
  onChange,
  options = [],
  placeholder = 'Seleccionar opción',
  emptyText = 'Sin opciones disponibles',
  icon: Icon = null,
  disabled = false,
  className = '',
  align = 'left',
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const selectedOption = options.find((opt) => String(opt.value) === String(value)) || null;
  const isDisabled = disabled || options.length === 0;

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={isDisabled}
        onClick={() => !isDisabled && setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2 rounded-xl border text-left transition-all duration-150 ${
          isDisabled
            ? 'bg-slate-100/90 border-slate-200 text-slate-400 cursor-not-allowed'
            : open
            ? 'bg-white border-blue-500 ring-2 ring-blue-500/20 text-slate-900 shadow-sm'
            : 'bg-white hover:bg-slate-50/80 border-slate-200/90 hover:border-slate-300 text-slate-800 shadow-sm'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {Icon && (
            <Icon
              className={`w-4 h-4 shrink-0 ${
                isDisabled ? 'text-slate-400' : open ? 'text-blue-600' : 'text-slate-500'
              }`}
            />
          )}
          {options.length === 0 ? (
            <span className="text-xs sm:text-sm font-medium truncate">{emptyText}</span>
          ) : selectedOption ? (
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                {selectedOption.label}
              </span>
              {selectedOption.badge && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-100 shrink-0">
                  {selectedOption.badge}
                </span>
              )}
            </div>
          ) : (
            <span className="text-xs sm:text-sm text-slate-500 truncate">{placeholder}</span>
          )}
        </div>

        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
            isDisabled ? 'text-slate-300' : 'text-slate-400'
          } ${open ? 'rotate-180 text-blue-600' : ''}`}
        />
      </button>

      {open && !isDisabled && (
        <div
          role="listbox"
          className={`absolute z-40 mt-1.5 min-w-full w-max max-w-xs bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl shadow-xl shadow-slate-900/10 py-1.5 animate-fade-in max-h-64 overflow-y-auto ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {options.map((opt) => {
            const isSelected = String(opt.value) === String(value);
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2 text-xs sm:text-sm transition-colors ${
                  isSelected
                    ? 'bg-blue-50/90 text-blue-700 font-bold'
                    : 'text-slate-700 hover:bg-slate-50 font-medium'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="truncate">{opt.label}</span>
                  {opt.badge && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold shrink-0 ${
                        isSelected
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {opt.badge}
                    </span>
                  )}
                </div>
                <Check
                  className={`w-4 h-4 shrink-0 transition-opacity ${
                    isSelected ? 'opacity-100 text-blue-600' : 'opacity-0'
                  }`}
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const STATUS_FILTER_OPTIONS = [
  { value: 'ALL', label: 'Todos los tipos (Entradas y Salidas)' },
  { value: 'IN', label: 'Solo Entradas (IN)' },
  { value: 'OUT', label: 'Solo Salidas (OUT)' },
];

export default function AdminDashboardPage({ onLogout }) {
  const [activeSection, setActiveSection] = useState('attendance'); // 'attendance', 'employees', 'whitelabel'
  const [tenantConfig, setTenantConfig] = useState({
    company_name: 'Sistema Biométrico On-Premise',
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

  // Exportaciones Mensuales Dinámicas (solo periodos con registros reales)
  const [availablePeriods, setAvailablePeriods] = useState([]); // [{ year, month, key, label, records_count }]
  const [selectedPeriodKey, setSelectedPeriodKey] = useState('');
  const [loadingPeriods, setLoadingPeriods] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportFeedback, setExportFeedback] = useState(null);

  // Modales Empleados
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDismissModal, setShowDismissModal] = useState(false);
  const [selectedEmpForDismiss, setSelectedEmpForDismiss] = useState(null);
  const [dismissReason, setDismissReason] = useState('');
  const [dismissError, setDismissError] = useState(null);
  const [configError, setConfigError] = useState(null);

  // Formulario Nuevo Empleado
  const [newCode, setNewCode] = useState('');
  const [newFirstName, setNewFirstName] = useState('');
  const [newLastName, setNewLastName] = useState('');
  const [capturedPhotoBase64, setCapturedPhotoBase64] = useState(null);
  const [enrollMode, setEnrollMode] = useState('camera');
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState(null);

  const handlePhotoFileUpload = (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        setCreateError('Por favor seleccione un archivo de imagen válido (JPG, PNG).');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setCapturedPhotoBase64(reader.result);
        setCreateError(null);
      };
      reader.readAsDataURL(file);
    }
  };

  // Formulario Whitelabel
  const [companyNameInput, setCompanyNameInput] = useState('');
  const [logoUrlInput, setLogoUrlInput] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);
  const [configSuccess, setConfigSuccess] = useState(null);
  const [logoError, setLogoError] = useState(false);
  const [previewLogoError, setPreviewLogoError] = useState(false);

  useEffect(() => {
    setLogoError(false);
  }, [tenantConfig.logo_url]);

  useEffect(() => {
    setPreviewLogoError(false);
  }, [logoUrlInput]);

  useEffect(() => {
    loadTenantConfig();
    loadAttendanceData();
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

  const loadAvailablePeriods = async () => {
    setLoadingPeriods(true);
    try {
      const periods = await api.getAvailableReportPeriods();
      const safePeriods = Array.isArray(periods) ? periods : [];
      setAvailablePeriods(safePeriods);

      if (safePeriods.length > 0) {
        setSelectedPeriodKey((prevKey) => {
          const stillExists = safePeriods.some((p) => p.key === prevKey);
          return stillExists ? prevKey : safePeriods[0].key;
        });
      } else {
        setSelectedPeriodKey('');
      }
    } catch (e) {
      console.error('Error cargando periodos disponibles:', e);
    } finally {
      setLoadingPeriods(false);
    }
  };

  const loadAttendanceData = async () => {
    setLoadingLogs(true);
    try {
      const [logs] = await Promise.all([
        api.getAttendanceLogs(150),
        loadAvailablePeriods(),
      ]);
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

  const selectedPeriod =
    availablePeriods.find((p) => p.key === selectedPeriodKey) || null;

  const periodSelectOptions = availablePeriods.map((p) => ({
    value: p.key,
    label: p.label,
    badge: `${p.records_count} ${p.records_count === 1 ? 'reg.' : 'regs.'}`,
  }));

  const handleExportPdf = async () => {
    if (!selectedPeriod) return;
    setExportingPdf(true);
    setExportFeedback(null);
    try {
      const filename = await api.exportMonthlyPdf(selectedPeriod.year, selectedPeriod.month);
      setExportFeedback({
        type: 'success',
        text: `PDF de auditoría (${selectedPeriod.label}) descargado como "${filename}" con cifrado AES-256.`,
      });
    } catch (err) {
      setExportFeedback({
        type: 'error',
        text: err.message || 'No se pudo generar el reporte PDF mensual.',
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportExcel = async () => {
    if (!selectedPeriod) return;
    setExportingExcel(true);
    setExportFeedback(null);
    try {
      const filename = await api.exportMonthlyExcel(selectedPeriod.year, selectedPeriod.month);
      setExportFeedback({
        type: 'success',
        text: `Reporte Excel editable (${selectedPeriod.label}) descargado como "${filename}".`,
      });
    } catch (err) {
      setExportFeedback({
        type: 'error',
        text: err.message || 'No se pudo generar el archivo Excel mensual.',
      });
    } finally {
      setExportingExcel(false);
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
      const msg = err.message || 'Error al enrolar empleado';
      setCreateError(msg);
      if (
        msg.includes('401') ||
        msg.toLowerCase().includes('expirad') ||
        msg.toLowerCase().includes('inválid') ||
        msg.toLowerCase().includes('sesión')
      ) {
        setTimeout(() => {
          if (onLogout) onLogout();
        }, 1800);
      }
    } finally {
      setCreateLoading(false);
    }
  };

  const handleDismissEmployee = async (e) => {
    e.preventDefault();
    if (!selectedEmpForDismiss) return;
    if (dismissReason.trim().length < 2) {
      setDismissError('Por favor ingresa un motivo de baja válido (mínimo 2 caracteres).');
      return;
    }

    setDismissError(null);
    try {
      await api.dismissEmployee(selectedEmpForDismiss.id, dismissReason.trim());
      setShowDismissModal(false);
      setSelectedEmpForDismiss(null);
      setDismissReason('');
      await loadEmployees();
    } catch (err) {
      setDismissError(err.message || 'No fue posible registrar la baja del colaborador.');
    }
  };

  const handleSaveWhitelabel = async (e) => {
    e.preventDefault();
    setSavingConfig(true);
    setConfigSuccess(null);
    setConfigError(null);

    try {
      const updated = await api.updateConfig({
        company_name: companyNameInput.trim(),
        logo_url: logoUrlInput.trim(),
      });
      setTenantConfig(updated);
      setConfigSuccess('Configuración de personalización guardada correctamente.');
      setTimeout(() => setConfigSuccess(null), 3000);
    } catch (err) {
      setConfigError(err.message || 'No se pudo actualizar la configuración corporativa.');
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
            {tenantConfig.logo_url && !logoError ? (
              <img
                src={tenantConfig.logo_url}
                alt={tenantConfig.company_name}
                className="h-9 w-auto max-w-[140px] object-contain rounded bg-white/10 p-1"
                onError={() => setLogoError(true)}
              />
            ) : (
              <DefaultLogo className="h-9 w-9 text-slate-100" />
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
            <span>Registros y Reportes</span>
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
          {/* SECCIÓN 1: REGISTROS DE ASISTENCIA + EXPORTACIÓN MENSUAL */}
          {activeSection === 'attendance' && (
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    Historial de Asistencia y Cortes Mensuales
                  </h2>
                  <p className="text-xs text-slate-500">
                    Registros inmutables en PostgreSQL con exportación para auditoría (PDF) y análisis (Excel)
                  </p>
                </div>
                <button
                  onClick={loadAttendanceData}
                  disabled={loadingLogs}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition self-start sm:self-auto"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
                  <span>Actualizar</span>
                </button>
              </div>

              {/* BARRA DE EXPORTACIÓN MENSUAL (SOLO PERIODOS CON REGISTROS REALES) */}
              <div className="mb-5 p-4 bg-gradient-to-br from-slate-50 to-slate-100/70 border border-slate-200/90 rounded-2xl shadow-sm">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 bg-slate-900 text-white rounded-xl shadow-sm shrink-0 mt-0.5">
                      <Calendar className="w-5 h-5 text-blue-400" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-slate-900">
                          Exportación de Corte Mensual
                        </h3>
                        {selectedPeriod && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-900 text-slate-100">
                            {selectedPeriod.label}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {availablePeriods.length > 0
                          ? 'Solo se listan meses y años con asistencias registradas, respetando fechas de alta y baja.'
                          : 'Los periodos de corte se habilitarán automáticamente cuando exista al menos un registro de asistencia.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {/* Selector Estilizado de Periodos con Registros */}
                    <SystemSelect
                      value={selectedPeriodKey}
                      onChange={(val) => {
                        setSelectedPeriodKey(val);
                        setExportFeedback(null);
                      }}
                      options={periodSelectOptions}
                      icon={Calendar}
                      disabled={loadingPeriods || availablePeriods.length === 0}
                      emptyText={loadingPeriods ? 'Consultando periodos...' : 'Sin meses con registros'}
                      className="min-w-[235px] flex-1 sm:flex-none"
                    />

                    {/* Botón Exportar PDF (No Modificable AES-256) */}
                    <button
                      type="button"
                      onClick={handleExportPdf}
                      disabled={!selectedPeriod || exportingPdf || exportingExcel}
                      className="inline-flex items-center justify-center gap-2 py-2 px-3.5 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold rounded-xl transition shadow-sm disabled:opacity-45 disabled:cursor-not-allowed"
                      title="Descargar PDF blindado con AES-256 (solo lectura e impresión)"
                    >
                      {exportingPdf ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <FileText className="w-4 h-4 text-rose-400" />
                      )}
                      <span>{exportingPdf ? 'Generando PDF...' : 'Exportar PDF'}</span>
                      <Lock className="w-3 h-3 text-slate-400" />
                    </button>

                    {/* Botón Exportar Excel (Editable) */}
                    <button
                      type="button"
                      onClick={handleExportExcel}
                      disabled={!selectedPeriod || exportingExcel || exportingPdf}
                      className="inline-flex items-center justify-center gap-2 py-2 px-3.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold rounded-xl transition shadow-sm disabled:opacity-45 disabled:cursor-not-allowed"
                      title="Descargar archivo .xlsx 100% editable para análisis interno"
                    >
                      {exportingExcel ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <FileSpreadsheet className="w-4 h-4" />
                      )}
                      <span>{exportingExcel ? 'Generando Excel...' : 'Exportar Excel'}</span>
                    </button>
                  </div>
                </div>

                {exportFeedback && (
                  <div
                    className={`mt-3 p-2.5 rounded-xl text-xs flex items-center gap-2 animate-fade-in ${
                      exportFeedback.type === 'success'
                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border border-rose-200 text-rose-700'
                    }`}
                  >
                    {exportFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                    <span>{exportFeedback.text}</span>
                  </div>
                )}
              </div>

              {/* Filtros */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                  <input
                    type="text"
                    value={searchEmployee}
                    onChange={(e) => setSearchEmployee(e.target.value)}
                    placeholder="Buscar por colaborador o código..."
                    className="w-full pl-9 pr-3.5 py-2 bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl text-xs sm:text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
                  />
                </div>

                <SystemSelect
                  value={filterStatus}
                  onChange={setFilterStatus}
                  options={STATUS_FILTER_OPTIONS}
                  icon={Filter}
                  align="right"
                />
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
                  onClick={() => {
                    setCreateError(null);
                    setCapturedPhotoBase64(null);
                    setShowCreateModal(true);
                  }}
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
                            e.currentTarget.onerror = null;
                            e.currentTarget.src =
                              "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 120' fill='none'><rect width='120' height='120' fill='%23f1f5f9'/><circle cx='60' cy='48' r='16' stroke='%23475569' stroke-width='5'/><path d='M32 92C32 78 44 68 60 68C76 68 88 78 88 92' stroke='%23475569' stroke-width='5' stroke-linecap='round'/></svg>";
                          }}
                        />
                        <div className="flex-1 min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 truncate">
                            {emp.full_name}
                          </h3>
                          <p className="text-xs font-mono text-slate-400">
                            Código: {emp.employee_code}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Alta: {new Date(emp.created_at).toLocaleDateString()}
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
                  Puedes definir el nombre base por cliente en <code>COMPANY_NAME</code> dentro del archivo <code>.env</code> o ajustarlo en vivo desde aquí.
                </p>
              </div>

              {configSuccess && (
                <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{configSuccess}</span>
                </div>
              )}

              {configError && (
                <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
                  <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{configError}</span>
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
                    placeholder="Ej. Grupo Industrial del Norte"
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
                    Este logo se desplegará en el kiosko y en el encabezado de los PDFs mensuales.
                  </p>
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                  <span className="text-xs font-semibold text-slate-600 block mb-2">
                    Vista previa del Logo:
                  </span>
                  {logoUrlInput && !previewLogoError ? (
                    <img
                      src={logoUrlInput}
                      alt="Vista previa"
                      className="h-24 object-contain mx-auto"
                      onError={() => setPreviewLogoError(true)}
                    />
                  ) : (
                    <DefaultLogo className="h-24 w-24 text-slate-800 mx-auto" />
                  )}
                </div>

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

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Fotografía de Referencia Biometría *
                </label>

                {capturedPhotoBase64 ? (
                  <div className="p-4 bg-emerald-50/50 border border-emerald-200 rounded-2xl text-center space-y-3">
                    <div className="relative inline-block">
                      <img
                        src={capturedPhotoBase64}
                        alt="Foto capturada"
                        className="w-36 h-36 object-cover rounded-2xl mx-auto border-2 border-emerald-500 shadow-md"
                      />
                      <span className="absolute -bottom-2 -right-2 bg-emerald-600 text-white rounded-full p-1 shadow">
                        <CheckCircle2 className="w-5 h-5" />
                      </span>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-emerald-800">
                        Fotografía facial lista para registrar
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Se extraerá el vector biométrico para el cotejo facial en kiosko
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCapturedPhotoBase64(null)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-medium transition shadow-sm"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Cambiar / Tomar otra foto</span>
                    </button>
                  </div>
                ) : (
                  <div>
                    <div className="flex rounded-xl bg-slate-100 p-1 mb-3">
                      <button
                        type="button"
                        onClick={() => setEnrollMode('camera')}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
                          enrollMode === 'camera'
                            ? 'bg-white text-blue-600 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Cámara en Vivo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEnrollMode('upload')}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
                          enrollMode === 'upload'
                            ? 'bg-white text-blue-600 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Subir Archivo JPG/PNG</span>
                      </button>
                    </div>

                    {enrollMode === 'camera' ? (
                      <div className="w-full">
                        <CameraCapture
                          onCapture={(base64) => setCapturedPhotoBase64(base64)}
                          captureButtonText="Capturar Fotografía de Rostro"
                          captureButtonClassName="mt-3 w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl transition shadow flex items-center justify-center gap-2 text-xs sm:text-sm"
                          isLoading={false}
                        />
                      </div>
                    ) : (
                      <div className="border-2 border-dashed border-slate-300 rounded-2xl p-6 text-center bg-slate-50 hover:bg-slate-100 transition">
                        <Upload className="w-10 h-10 text-slate-400 mx-auto mb-2" />
                        <label className="cursor-pointer text-xs font-semibold text-blue-600 hover:text-blue-700 block">
                          <span>Seleccionar imagen desde tu computadora</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={handlePhotoFileUpload}
                            className="hidden"
                          />
                        </label>
                        <p className="text-[11px] text-slate-400 mt-1">
                          Formatos aceptados: JPG o PNG. Rostro iluminado y frontal.
                        </p>
                      </div>
                    )}
                  </div>
                )}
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

            {dismissError && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
                {dismissError}
              </div>
            )}

            <form onSubmit={handleDismissEmployee} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Motivo de la Baja Laboral *
                </label>
                <textarea
                  required
                  minLength={2}
                  rows={3}
                  value={dismissReason}
                  onChange={(e) => {
                    setDismissReason(e.target.value);
                    if (dismissError) setDismissError(null);
                  }}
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
