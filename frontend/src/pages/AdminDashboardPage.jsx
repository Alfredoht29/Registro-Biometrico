import React, { useState, useEffect, useRef } from 'react';
import {
  Users,
  ClipboardList,
  Sliders,
  Clock,
  LogOut,
  Calendar,
  Filter,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Plus,
  UserX,
  UserCheck,
  Edit3,
  Trash2,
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
  Check,
  MessageSquarePlus,
} from 'lucide-react';
import { api } from '../services/api';
import CameraCapture from '../components/CameraCapture';
import DefaultLogo from '../components/DefaultLogo';

/**
 * Modal nativo <dialog> accesible usando showModal() sin role="dialog" ni aria-modal redundantes.
 */
function NativeDialog({ open, onClose, titleId, children, maxWidth = 'max-w-lg' }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = '';
        }
        if (onClose) onClose();
      }}
      className={`w-full ${maxWidth} rounded-2xl p-0 bg-white text-slate-800 border border-slate-200 shadow-2xl`}
    >
      {open && <div className="p-6 max-h-[90vh] overflow-y-auto">{children}</div>}
    </dialog>
  );
}

/**
 * Componente Select personalizado acorde al sistema de diseño.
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
  { value: 'LATE', label: 'Solo Entradas con Retardo' },
];

function formatTimeHHMM(timeStr) {
  if (!timeStr) return '';
  return String(timeStr).slice(0, 5);
}

export default function AdminDashboardPage({ onLogout }) {
  const [activeSection, setActiveSection] = useState('attendance'); // 'attendance', 'employees', 'schedules', 'whitelabel'
  const [tenantConfig, setTenantConfig] = useState({
    company_name: 'Sistema Biométrico',
    logo_url: '',
    primary_color: '#2563eb',
  });

  // Licencias de la empresa
  const [licenseStatus, setLicenseStatus] = useState({
    active_count: 0,
    dismissed_count: 0,
    employee_limit: null,
    plan_name: null,
    status: 'ACTIVE',
    can_add: true,
  });

  // Datos principales
  const [attendanceLogs, setAttendanceLogs] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [loadingSchedules, setLoadingSchedules] = useState(false);

  // Filtros de Asistencia
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [searchEmployee, setSearchEmployee] = useState('');

  // Modal Justificación de Retraso
  const [justifyModalOpen, setJustifyModalOpen] = useState(false);
  const [selectedAttForJustify, setSelectedAttForJustify] = useState(null);
  const [justificacionInput, setJustificacionInput] = useState('');
  const [justifyingLoading, setJustifyingLoading] = useState(false);
  const [justifyError, setJustifyError] = useState(null);

  // Exportaciones Mensuales Dinámicas
  const [availablePeriods, setAvailablePeriods] = useState([]);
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
  const [empActionFeedback, setEmpActionFeedback] = useState(null);

  // Modal Editar Empleado / Horario
  const [editEmpModalOpen, setEditEmpModalOpen] = useState(false);
  const [selectedEmpForEdit, setSelectedEmpForEdit] = useState(null);
  const [editEmpForm, setEditEmpForm] = useState({
    employee_code: '',
    first_name: '',
    last_name: '',
    horario_id: '',
  });
  const [savingEmpEdit, setSavingEmpEdit] = useState(false);
  const [editEmpError, setEditEmpError] = useState(null);

  // Formulario Nuevo Empleado
  const [newCode, setNewCode] = useState('');
  const [newFirstName, setNewFirstName] = useState('');
  const [newLastName, setNewLastName] = useState('');
  const [newHorarioId, setNewHorarioId] = useState('');
  const [capturedPhotoBase64, setCapturedPhotoBase64] = useState(null);
  const [enrollMode, setEnrollMode] = useState('camera');
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState(null);

  // Modal Crear / Editar Horario
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState(null);
  const [scheduleForm, setScheduleForm] = useState({
    name: '',
    entry_time: '09:00',
    tolerance_minutes: 10,
    is_default: false,
  });
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [scheduleError, setScheduleError] = useState(null);

  // Edición rápida de horario por defecto del Tenant
  const [quickEntryTime, setQuickEntryTime] = useState('09:00');
  const [quickTolerance, setQuickTolerance] = useState(10);
  const [savingQuickSchedule, setSavingQuickSchedule] = useState(false);
  const [quickScheduleFeedback, setQuickScheduleFeedback] = useState(null);

  // Formulario Whitelabel
  const [companyNameInput, setCompanyNameInput] = useState('');
  const [logoUrlInput, setLogoUrlInput] = useState('');
  const [primaryColorInput, setPrimaryColorInput] = useState('#2563eb');
  const [savingConfig, setSavingConfig] = useState(false);
  const [configSuccess, setConfigSuccess] = useState(null);
  const [configError, setConfigError] = useState(null);
  const [logoError, setLogoError] = useState(false);
  const [previewLogoError, setPreviewLogoError] = useState(false);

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

  useEffect(() => {
    setLogoError(false);
  }, [tenantConfig.logo_url]);

  useEffect(() => {
    setPreviewLogoError(false);
  }, [logoUrlInput]);

  useEffect(() => {
    loadTenantConfig();
    loadAttendanceData();
    loadEmployeesAndLicenses();
    loadSchedules();
  }, []);

  const applyPrimaryColorCssVar = (hexColor) => {
    const safeColor = hexColor || '#2563eb';
    document.documentElement.style.setProperty('--primary-color', safeColor);
  };

  const loadTenantConfig = async () => {
    try {
      const cfg = await api.getConfig();
      if (cfg) {
        const resolvedName = cfg.name || cfg.company_name || 'Sistema Biométrico';
        const resolvedColor = cfg.primary_color || '#2563eb';
        setTenantConfig({
          ...cfg,
          company_name: resolvedName,
          primary_color: resolvedColor,
        });
        setCompanyNameInput(resolvedName);
        setLogoUrlInput(cfg.logo_url || '');
        setPrimaryColorInput(resolvedColor);
        applyPrimaryColorCssVar(resolvedColor);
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
      setAttendanceLogs(logs || []);
    } catch (e) {
      console.error('Error cargando asistencias:', e);
    } finally {
      setLoadingLogs(false);
    }
  };

  const loadEmployeesAndLicenses = async () => {
    setLoadingEmployees(true);
    try {
      const [emps, lic] = await Promise.all([
        api.getEmployees(true),
        api.getLicenseStatus(),
      ]);
      setEmployees(emps || []);
      if (lic) {
        setLicenseStatus(lic);
      }
    } catch (e) {
      console.error('Error cargando empleados y licencias:', e);
    } finally {
      setLoadingEmployees(false);
    }
  };

  const loadSchedules = async () => {
    setLoadingSchedules(true);
    try {
      const data = await api.getSchedules();
      const list = data || [];
      setSchedules(list);
      const def = list.find((s) => s.is_default) || list[0] || null;
      if (def) {
        setQuickEntryTime(formatTimeHHMM(def.entry_time) || '09:00');
        setQuickTolerance(def.tolerance_minutes ?? 10);
      }
    } catch (e) {
      console.error('Error cargando horarios:', e);
    } finally {
      setLoadingSchedules(false);
    }
  };

  const handleSaveQuickDefaultSchedule = async (e) => {
    e.preventDefault();
    setSavingQuickSchedule(true);
    setQuickScheduleFeedback(null);
    try {
      const currentDefault = schedules.find((s) => s.is_default) || schedules[0] || null;
      if (currentDefault) {
        await api.updateSchedule(currentDefault.id, {
          name: currentDefault.name || 'Horario General',
          entry_time: quickEntryTime,
          tolerance_minutes: Number(quickTolerance),
          is_default: true,
        });
      } else {
        await api.createSchedule({
          name: 'Horario General',
          entry_time: quickEntryTime,
          tolerance_minutes: Number(quickTolerance),
          is_default: true,
        });
      }
      await Promise.all([loadSchedules(), loadEmployeesAndLicenses()]);
      setQuickScheduleFeedback({
        type: 'success',
        text: `Horario por defecto actualizado (${quickEntryTime} hrs, ${quickTolerance} min de tolerancia).`,
      });
      setTimeout(() => setQuickScheduleFeedback(null), 4000);
    } catch (err) {
      setQuickScheduleFeedback({
        type: 'error',
        text: err.message || 'No se pudo actualizar el horario por defecto.',
      });
    } finally {
      setSavingQuickSchedule(false);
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

  // Justificar retardo
  const openJustifyModal = (log) => {
    setSelectedAttForJustify(log);
    setJustificacionInput('');
    setJustifyError(null);
    setJustifyModalOpen(true);
  };

  const handleJustifySubmit = async (e) => {
    e.preventDefault();
    if (!selectedAttForJustify) return;
    if (justificacionInput.trim().length < 3) {
      setJustifyError('Escribe una justificación breve (mínimo 3 caracteres).');
      return;
    }
    setJustifyingLoading(true);
    setJustifyError(null);
    try {
      const updated = await api.justifyAttendance(
        selectedAttForJustify.id,
        justificacionInput.trim()
      );
      setAttendanceLogs((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      setJustifyModalOpen(false);
      setSelectedAttForJustify(null);
      setJustificacionInput('');
    } catch (err) {
      setJustifyError(err.message || 'No se pudo guardar la justificación.');
    } finally {
      setJustifyingLoading(false);
    }
  };

  // Crear empleado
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
        horario_id: newHorarioId !== '' ? Number(newHorarioId) : null,
      });

      setShowCreateModal(false);
      setNewCode('');
      setNewFirstName('');
      setNewLastName('');
      setNewHorarioId('');
      setCapturedPhotoBase64(null);
      setEmpActionFeedback({
        type: 'success',
        text: 'Colaborador enrolado correctamente.',
      });
      await loadEmployeesAndLicenses();
    } catch (err) {
      const msg = err.message || 'Error al enrolar empleado';
      setCreateError(msg);
      if (err.status === 401 && onLogout) {
        setTimeout(() => onLogout(), 1500);
      }
    } finally {
      setCreateLoading(false);
    }
  };

  // Editar empleado / horario
  const openEditEmployeeModal = (emp) => {
    setSelectedEmpForEdit(emp);
    setEditEmpError(null);
    setEditEmpForm({
      employee_code: emp.employee_code || '',
      first_name: emp.first_name || '',
      last_name: emp.last_name || '',
      horario_id: emp.horario_id ? String(emp.horario_id) : '',
    });
    setEditEmpModalOpen(true);
  };

  const handleSaveEmployeeEdit = async (e) => {
    e.preventDefault();
    if (!selectedEmpForEdit) return;
    setSavingEmpEdit(true);
    setEditEmpError(null);
    try {
      await api.updateEmployee(selectedEmpForEdit.id, {
        employee_code: editEmpForm.employee_code.trim(),
        first_name: editEmpForm.first_name.trim(),
        last_name: editEmpForm.last_name.trim(),
        horario_id: editEmpForm.horario_id !== '' ? Number(editEmpForm.horario_id) : null,
      });
      setEditEmpModalOpen(false);
      setSelectedEmpForEdit(null);
      setEmpActionFeedback({
        type: 'success',
        text: 'Datos y horario del colaborador actualizados.',
      });
      await loadEmployeesAndLicenses();
    } catch (err) {
      setEditEmpError(err.message || 'No se pudo actualizar el colaborador.');
    } finally {
      setSavingEmpEdit(false);
    }
  };

  // Dar de baja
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
      setEmpActionFeedback({
        type: 'success',
        text: 'Baja registrada. La licencia ha quedado disponible.',
      });
      await loadEmployeesAndLicenses();
    } catch (err) {
      setDismissError(err.message || 'No fue posible registrar la baja del colaborador.');
    }
  };

  // Reactivar empleado
  const handleReactivateEmployee = async (emp) => {
    setEmpActionFeedback(null);
    try {
      await api.reactivateEmployee(emp.id);
      setEmpActionFeedback({
        type: 'success',
        text: `Colaborador "${emp.full_name}" reactivado correctamente.`,
      });
      await loadEmployeesAndLicenses();
    } catch (err) {
      setEmpActionFeedback({
        type: 'error',
        text: err.message || 'No se pudo reactivar al colaborador.',
      });
    }
  };

  // CRUD Horarios
  const openCreateScheduleModal = () => {
    setEditingSchedule(null);
    setScheduleError(null);
    setScheduleForm({
      name: '',
      entry_time: '09:00',
      tolerance_minutes: 10,
      is_default: schedules.length === 0,
    });
    setScheduleModalOpen(true);
  };

  const openEditScheduleModal = (sched) => {
    setEditingSchedule(sched);
    setScheduleError(null);
    setScheduleForm({
      name: sched.name || '',
      entry_time: formatTimeHHMM(sched.entry_time) || '09:00',
      tolerance_minutes: sched.tolerance_minutes ?? 10,
      is_default: Boolean(sched.is_default),
    });
    setScheduleModalOpen(true);
  };

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    setSavingSchedule(true);
    setScheduleError(null);
    try {
      const payload = {
        name: scheduleForm.name.trim(),
        entry_time: scheduleForm.entry_time,
        tolerance_minutes: Number(scheduleForm.tolerance_minutes),
        is_default: Boolean(scheduleForm.is_default),
      };
      if (editingSchedule) {
        await api.updateSchedule(editingSchedule.id, payload);
      } else {
        await api.createSchedule(payload);
      }
      setScheduleModalOpen(false);
      await Promise.all([loadSchedules(), loadEmployeesAndLicenses()]);
    } catch (err) {
      setScheduleError(err.message || 'No se pudo guardar el horario.');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleDeleteSchedule = async (sched) => {
    try {
      await api.deleteSchedule(sched.id);
      await Promise.all([loadSchedules(), loadEmployeesAndLicenses()]);
    } catch (err) {
      alert(err.message || 'No se pudo eliminar el horario.');
    }
  };

  // Guardar Whitelabel
  const handleSaveWhitelabel = async (e) => {
    e.preventDefault();
    setSavingConfig(true);
    setConfigSuccess(null);
    setConfigError(null);

    try {
      const updated = await api.updateConfig({
        name: companyNameInput.trim(),
        company_name: companyNameInput.trim(),
        logo_url: logoUrlInput.trim(),
        primary_color: primaryColorInput,
      });
      const resolvedName = updated.name || updated.company_name || companyNameInput.trim();
      const resolvedColor = updated.primary_color || primaryColorInput;
      setTenantConfig({
        ...updated,
        company_name: resolvedName,
        primary_color: resolvedColor,
      });
      applyPrimaryColorCssVar(resolvedColor);
      setConfigSuccess('Configuración corporativa guardada correctamente.');
      setTimeout(() => setConfigSuccess(null), 3000);
    } catch (err) {
      setConfigError(err.message || 'No se pudo actualizar la configuración corporativa.');
    } finally {
      setSavingConfig(false);
    }
  };

  // Filtrado de registros de asistencia (incluyendo mes/año seleccionado)
  const filteredLogs = attendanceLogs.filter((log) => {
    const matchesStatus =
      filterStatus === 'ALL'
        ? true
        : filterStatus === 'LATE'
        ? log.status === 'IN' && Boolean(log.is_late)
        : log.status === filterStatus;
    const matchesSearch =
      !searchEmployee ||
      (log.employee_name && log.employee_name.toLowerCase().includes(searchEmployee.toLowerCase())) ||
      (log.employee_code && log.employee_code.toLowerCase().includes(searchEmployee.toLowerCase()));
    const matchesPeriod = !selectedPeriodKey
      ? true
      : (() => {
          const dt = new Date(log.timestamp);
          if (Number.isNaN(dt.getTime())) return true;
          const logKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
          return logKey === selectedPeriodKey;
        })();
    return matchesStatus && matchesSearch && matchesPeriod;
  });

  const isAtLicenseLimit =
    licenseStatus.employee_limit !== null &&
    licenseStatus.employee_limit !== undefined &&
    licenseStatus.active_count >= licenseStatus.employee_limit;
  const isSubscriptionSuspended = licenseStatus.status !== 'ACTIVE';
  const licenseBlocked = isAtLicenseLimit || isSubscriptionSuspended;

  const defaultSchedule = schedules.find((s) => s.is_default) || null;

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
                Panel Administrativo • {licenseStatus.plan_name || 'Multi-Tenant'}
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
              type="button"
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
        <aside className="w-full md:w-64 shrink-0 space-y-1.5">
          <button
            type="button"
            onClick={() => setActiveSection('attendance')}
            style={
              activeSection === 'attendance'
                ? { backgroundColor: 'var(--primary-color, #2563eb)' }
                : undefined
            }
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-semibold text-sm transition text-left ${
              activeSection === 'attendance'
                ? 'text-white shadow-md'
                : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-200'
            }`}
          >
            <ClipboardList className="w-5 h-5" />
            <span>Registros y Reportes</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('employees')}
            style={
              activeSection === 'employees'
                ? { backgroundColor: 'var(--primary-color, #2563eb)' }
                : undefined
            }
            className={`w-full flex items-center justify-between gap-2 px-4 py-3 rounded-xl font-semibold text-sm transition text-left ${
              activeSection === 'employees'
                ? 'text-white shadow-md'
                : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-200'
            }`}
          >
            <div className="flex items-center gap-3">
              <Users className="w-5 h-5" />
              <span>Colaboradores</span>
            </div>
            <span
              className={`text-[11px] font-mono px-2 py-0.5 rounded-full ${
                activeSection === 'employees'
                  ? 'bg-white/20 text-white'
                  : isAtLicenseLimit
                  ? 'bg-rose-100 text-rose-700'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {licenseStatus.employee_limit !== null
                ? `${licenseStatus.active_count}/${licenseStatus.employee_limit}`
                : licenseStatus.active_count}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('schedules')}
            style={
              activeSection === 'schedules'
                ? { backgroundColor: 'var(--primary-color, #2563eb)' }
                : undefined
            }
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-semibold text-sm transition text-left ${
              activeSection === 'schedules'
                ? 'text-white shadow-md'
                : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-200'
            }`}
          >
            <Clock className="w-5 h-5" />
            <span>Horarios</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('whitelabel')}
            style={
              activeSection === 'whitelabel'
                ? { backgroundColor: 'var(--primary-color, #2563eb)' }
                : undefined
            }
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-semibold text-sm transition text-left ${
              activeSection === 'whitelabel'
                ? 'text-white shadow-md'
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
                    Registros inmutables en PostgreSQL con control de retardos, justificaciones y exportación mensual
                  </p>
                </div>
                <button
                  type="button"
                  onClick={loadAttendanceData}
                  disabled={loadingLogs}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition self-start sm:self-auto"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
                  <span>Actualizar</span>
                </button>
              </div>

              {/* BARRA DE EXPORTACIÓN MENSUAL */}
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
                    role="status"
                    aria-live="polite"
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
              <search className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                  <input
                    type="search"
                    aria-label="Buscar colaborador o código"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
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
              </search>

              {/* Tabla de Asistencia (Sin columna de similitud/porcentaje; con retardos y justificación) */}
              <div
                tabIndex={0}
                role="region"
                aria-label="Historial de asistencias de colaboradores"
                className="overflow-x-auto rounded-xl border border-slate-200"
              >
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 sticky top-0 z-10">
                    <tr>
                      <th scope="col" className="py-3 px-4">Fecha y Hora</th>
                      <th scope="col" className="py-3 px-4">Colaborador</th>
                      <th scope="col" className="py-3 px-4">Tipo</th>
                      <th scope="col" className="py-3 px-4">Puntualidad / Justificación</th>
                      <th scope="col" className="py-3 px-4">Dirección / Ubicación Resuelta</th>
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
                        <tr
                          key={log.id}
                          className={`transition ${
                            log.is_late
                              ? 'bg-rose-50/45 hover:bg-rose-50/75'
                              : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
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
                          <td className="py-3 px-4 whitespace-nowrap">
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
                          <td className="py-3 px-4 max-w-xs">
                            {log.status !== 'IN' ? (
                              <span className="text-xs text-slate-400">—</span>
                            ) : log.is_late ? (
                              <div className="space-y-1.5">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  <span>Retardo</span>
                                </span>

                                {log.justificacion_retraso ? (
                                  <div className="p-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-700">
                                    <span className="font-semibold text-slate-900 block text-[11px]">
                                      Justificación registrada:
                                    </span>
                                    <span className="leading-snug block mt-0.5">
                                      {log.justificacion_retraso}
                                    </span>
                                  </div>
                                ) : (
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() => openJustifyModal(log)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-50 border border-rose-300 text-rose-700 rounded-lg text-[11px] font-semibold shadow-sm transition"
                                    >
                                      <MessageSquarePlus className="w-3.5 h-3.5" />
                                      <span>Justificar retardo</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3 shrink-0" />
                                <span>Puntual</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 max-w-xs text-slate-600 text-xs">
                            {(() => {
                              const hasCoords =
                                log.latitude !== null &&
                                log.latitude !== undefined &&
                                log.longitude !== null &&
                                log.longitude !== undefined;
                              const mapsUrl =
                                log.maps_url ||
                                (hasCoords
                                  ? `https://www.google.com/maps?q=${log.latitude},${log.longitude}`
                                  : null);
                              if (mapsUrl) {
                                return (
                                  <a
                                    href={mapsUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={`Abrir en Google Maps (${log.location_address})`}
                                    className="group flex items-start gap-1.5 text-slate-700 hover:text-blue-600 transition"
                                  >
                                    <MapPin className="w-3.5 h-3.5 text-blue-500 shrink-0 mt-0.5" />
                                    <span className="min-w-0">
                                      <span className="block truncate underline decoration-slate-300 group-hover:decoration-blue-500">
                                        {log.location_address}
                                      </span>
                                      {hasCoords && (
                                        <span className="inline-flex items-center gap-1 text-[10px] font-mono text-blue-600 mt-0.5">
                                          <span>
                                            {Number(log.latitude).toFixed(5)}, {Number(log.longitude).toFixed(5)}
                                          </span>
                                          <ExternalLink className="w-2.5 h-2.5" />
                                        </span>
                                      )}
                                    </span>
                                  </a>
                                );
                              }
                              return (
                                <div className="flex items-start gap-1">
                                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                                  <span className="truncate" title={log.location_address}>
                                    {log.location_address}
                                  </span>
                                </div>
                              );
                            })()}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SECCIÓN 2: EMPLEADOS, LICENCIAS Y BAJAS */}
          {activeSection === 'employees' && (
            <div>
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-xl font-bold text-slate-900">
                      Gestión de Colaboradores y Licencias
                    </h2>
                    {/* Badge de Licencias Activas */}
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold font-mono border ${
                        licenseBlocked
                          ? 'bg-rose-100 text-rose-800 border-rose-200'
                          : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>
                        {licenseStatus.employee_limit !== null &&
                        licenseStatus.employee_limit !== undefined
                          ? `${licenseStatus.active_count} / ${licenseStatus.employee_limit} activas`
                          : `${licenseStatus.active_count} activas`}
                      </span>
                    </span>
                    {licenseStatus.plan_name && (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                        {licenseStatus.plan_name}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Solo los colaboradores activos ocupan licencia. Los dados de baja conservan su historial de asistencia sin costo.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={licenseBlocked}
                  onClick={() => {
                    setCreateError(null);
                    setCapturedPhotoBase64(null);
                    setNewHorarioId('');
                    setShowCreateModal(true);
                  }}
                  style={
                    !licenseBlocked
                      ? { backgroundColor: 'var(--primary-color, #2563eb)' }
                      : undefined
                  }
                  className={`inline-flex items-center gap-2 px-4 py-2 font-semibold rounded-xl text-xs sm:text-sm transition self-start lg:self-auto ${
                    licenseBlocked
                      ? 'bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-300'
                      : 'hover:opacity-95 text-white shadow-md'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {isAtLicenseLimit
                      ? 'Límite de Licencias Alcanzado'
                      : 'Enrolar Nuevo Colaborador'}
                  </span>
                </button>
              </div>

              {/* Aviso de bloqueo visual al llegar al límite o suspensión */}
              {licenseBlocked && (
                <div
                  role="status"
                  className="mb-4 p-3.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-xs flex items-start gap-2.5"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">
                      {isSubscriptionSuspended
                        ? 'Suscripción suspendida'
                        : `Has alcanzado las ${licenseStatus.employee_limit} licencias activas de tu ${licenseStatus.plan_name || 'plan'}`}
                    </p>
                    <p className="text-amber-800/90 mt-0.5">
                      {isSubscriptionSuspended
                        ? 'Contacta al administrador de la plataforma para reactivar tu suscripción.'
                        : 'Para enrolar o reactivar a otro colaborador, solicita una ampliación de plan o da de baja una licencia activa.'}
                    </p>
                  </div>
                </div>
              )}

              {empActionFeedback && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`mb-4 p-3 rounded-xl text-xs flex items-center justify-between gap-2 ${
                    empActionFeedback.type === 'success'
                      ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border border-rose-200 text-rose-700'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {empActionFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                    <span>{empActionFeedback.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEmpActionFeedback(null)}
                    className="underline font-semibold"
                  >
                    Cerrar
                  </button>
                </div>
              )}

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
                  employees.map((emp) => {
                    const schedText = emp.horario_name
                      ? `${emp.horario_name} (${formatTimeHHMM(emp.horario_entry_time)})`
                      : defaultSchedule
                      ? `${defaultSchedule.name} (${formatTimeHHMM(defaultSchedule.entry_time)}) • Por defecto`
                      : 'Sin horario asignado';

                    return (
                      <div
                        key={emp.id}
                        className={`border rounded-2xl p-4 flex flex-col justify-between transition ${
                          emp.is_active
                            ? 'bg-white border-slate-200 shadow-sm'
                            : 'bg-slate-50 border-slate-200 opacity-85'
                        }`}
                      >
                        <div>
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
                              <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1 truncate">
                                <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                                <span className="truncate" title={schedText}>
                                  {schedText}
                                </span>
                              </p>
                              <span
                                className={`inline-block mt-1.5 px-2 py-0.5 rounded text-[10px] font-bold ${
                                  emp.is_active
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {emp.is_active ? 'Licencia Activa' : 'Dado de Baja (Sin licencia)'}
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
                        </div>

                        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditEmployeeModal(emp)}
                            className="flex-1 py-1.5 px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition flex items-center justify-center gap-1.5"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Editar / Horario</span>
                          </button>

                          {emp.is_active ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedEmpForDismiss(emp);
                                setDismissError(null);
                                setShowDismissModal(true);
                              }}
                              className="flex-1 py-1.5 px-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-lg transition flex items-center justify-center gap-1.5"
                            >
                              <UserX className="w-3.5 h-3.5" />
                              <span>Dar de Baja</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={licenseBlocked}
                              onClick={() => handleReactivateEmployee(emp)}
                              title={
                                licenseBlocked
                                  ? 'Sin licencias activas disponibles en tu plan'
                                  : 'Reactivar colaborador'
                              }
                              className={`flex-1 py-1.5 px-2.5 text-xs font-semibold rounded-lg transition flex items-center justify-center gap-1.5 ${
                                licenseBlocked
                                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                              }`}
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Reactivar</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* SECCIÓN 3: HORARIOS Y TOLERANCIAS */}
          {activeSection === 'schedules' && (
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    Horarios de Entrada y Tolerancia
                  </h2>
                  <p className="text-xs text-slate-500">
                    Define la hora de entrada y minutos de tolerancia para detectar automáticamente retardos en marcajes de Entrada (IN).
                  </p>
                </div>

                <button
                  type="button"
                  onClick={openCreateScheduleModal}
                  style={{ backgroundColor: 'var(--primary-color, #2563eb)' }}
                  className="inline-flex items-center gap-2 px-4 py-2 hover:opacity-95 text-white font-semibold rounded-xl text-xs sm:text-sm shadow-md transition self-start sm:self-auto"
                >
                  <Plus className="w-4 h-4" />
                  <span>Nuevo Horario</span>
                </button>
              </div>

              {/* Edición Rápida del Horario por Defecto */}
              <form
                onSubmit={handleSaveQuickDefaultSchedule}
                className="mb-6 p-4 bg-slate-50 border border-slate-200 rounded-2xl"
              >
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                  <div className="flex-1">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-blue-600" />
                      <span>Horario de Entrada por Defecto</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Ajusta directamente la hora de entrada (formato 24h) y los minutos de tolerancia para tu empresa.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-end gap-3">
                    <div>
                      <label
                        htmlFor="quick-entry-time"
                        className="block text-[11px] font-semibold text-slate-700 mb-1"
                      >
                        Hora de Entrada
                      </label>
                      <input
                        id="quick-entry-time"
                        type="time"
                        required
                        value={quickEntryTime}
                        onChange={(e) => setQuickEntryTime(e.target.value)}
                        className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="quick-tolerance-min"
                        className="block text-[11px] font-semibold text-slate-700 mb-1"
                      >
                        Tolerancia (min)
                      </label>
                      <input
                        id="quick-tolerance-min"
                        type="number"
                        required
                        min={0}
                        max={240}
                        value={quickTolerance}
                        onChange={(e) => setQuickTolerance(e.target.value)}
                        className="w-28 px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={savingQuickSchedule}
                      style={{ backgroundColor: 'var(--primary-color, #2563eb)' }}
                      className="px-4 py-2 hover:opacity-95 text-white font-bold rounded-xl text-xs sm:text-sm shadow transition disabled:opacity-50"
                    >
                      {savingQuickSchedule ? 'Guardando...' : 'Guardar Horario'}
                    </button>
                  </div>
                </div>

                {quickScheduleFeedback && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`mt-3 p-2.5 rounded-xl text-xs flex items-center gap-2 ${
                      quickScheduleFeedback.type === 'success'
                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border border-rose-200 text-rose-700'
                    }`}
                  >
                    {quickScheduleFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                    <span>{quickScheduleFeedback.text}</span>
                  </div>
                )}
              </form>

              <div
                tabIndex={0}
                role="region"
                aria-label="Tabla de horarios configurados"
                className="overflow-x-auto rounded-xl border border-slate-200"
              >
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th scope="col" className="py-3 px-4">Nombre del Horario</th>
                      <th scope="col" className="py-3 px-4">Hora de Entrada</th>
                      <th scope="col" className="py-3 px-4">Tolerancia</th>
                      <th scope="col" className="py-3 px-4">Asignación Base</th>
                      <th scope="col" className="py-3 px-4 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loadingSchedules ? (
                      <tr>
                        <td colSpan="5" className="py-8 text-center text-slate-400">
                          Cargando horarios...
                        </td>
                      </tr>
                    ) : schedules.length === 0 ? (
                      <tr>
                        <td colSpan="5" className="py-8 text-center text-slate-400">
                          No hay horarios configurados. Crea uno para evaluar puntualidad.
                        </td>
                      </tr>
                    ) : (
                      schedules.map((sched) => (
                        <tr key={sched.id} className="hover:bg-slate-50/80 transition">
                          <td className="py-3 px-4 font-bold text-slate-900">{sched.name}</td>
                          <td className="py-3 px-4 font-mono text-slate-700">
                            {formatTimeHHMM(sched.entry_time)} hrs
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {sched.tolerance_minutes} min
                          </td>
                          <td className="py-3 px-4">
                            {sched.is_default ? (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800">
                                Por defecto
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">Opcional</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openEditScheduleModal(sched)}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Editar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSchedule(sched)}
                                className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Eliminar</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SECCIÓN 4: CONFIGURACIÓN WHITELABEL */}
          {activeSection === 'whitelabel' && (
            <div className="max-w-2xl">
              <div className="mb-6 pb-4 border-b border-slate-100">
                <h2 className="text-xl font-bold text-slate-900">
                  Personalización Corporativa (Whitelabel)
                </h2>
                <p className="text-xs text-slate-500">
                  Personaliza el nombre, logotipo y color primario (<code>--primary-color</code>) de tu subdominio.
                </p>
              </div>

              {configSuccess && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2"
                >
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

              <form onSubmit={handleSaveWhitelabel} method="post" className="space-y-4">
                <div>
                  <label htmlFor="wl-company-name" className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombre de la Empresa o Institución *
                  </label>
                  <input
                    id="wl-company-name"
                    name="company_name"
                    type="text"
                    required
                    value={companyNameInput}
                    onChange={(e) => setCompanyNameInput(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Ej. Grupo Industrial del Norte"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="wl-logo-url" className="block text-xs font-semibold text-slate-700 mb-1">
                      URL Directa de Logo Corporativo (PNG/SVG/JPG)
                    </label>
                    <input
                      id="wl-logo-url"
                      name="logo_url"
                      type="url"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={logoUrlInput}
                      onChange={(e) => setLogoUrlInput(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="https://tu-servidor/logo.png"
                    />
                  </div>

                  <div>
                    <label htmlFor="wl-primary-color" className="block text-xs font-semibold text-slate-700 mb-1">
                      Color Primario
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="wl-primary-color"
                        name="primary_color"
                        type="color"
                        value={primaryColorInput}
                        onChange={(e) => setPrimaryColorInput(e.target.value)}
                        className="h-9 w-12 rounded-lg border border-slate-200 cursor-pointer p-0.5"
                      />
                      <span className="text-xs font-mono text-slate-600">{primaryColorInput}</span>
                    </div>
                  </div>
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
                  style={{ backgroundColor: primaryColorInput || 'var(--primary-color, #2563eb)' }}
                  className="py-2.5 px-6 hover:opacity-95 text-white font-bold rounded-xl transition shadow text-xs sm:text-sm disabled:opacity-50"
                >
                  {savingConfig ? 'Guardando...' : 'Guardar Cambios Whitelabel'}
                </button>
              </form>
            </div>
          )}
        </main>
      </div>

      {/* MODAL: JUSTIFICAR RETARDO */}
      <NativeDialog
        open={justifyModalOpen}
        onClose={() => setJustifyModalOpen(false)}
        titleId="justify-modal-title"
        maxWidth="max-w-md"
      >
        <h1 id="justify-modal-title" className="text-lg font-bold text-slate-900 mb-1">
          Justificar Retardo de Entrada
        </h1>
        <p className="text-xs text-slate-500 mb-4">
          Colaborador:{' '}
          <strong className="text-slate-800">{selectedAttForJustify?.employee_name}</strong> •{' '}
          {selectedAttForJustify && new Date(selectedAttForJustify.timestamp).toLocaleString()}.
          <span className="block mt-1 text-amber-700 font-medium">
            Nota de auditoría: una vez guardada, la justificación queda sellada de forma inmutable.
          </span>
        </p>

        {justifyError && (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
            {justifyError}
          </div>
        )}

        <form onSubmit={handleJustifySubmit} method="post" className="space-y-4">
          <div>
            <label htmlFor="justificacion-textarea" className="block text-xs font-semibold text-slate-700 mb-1">
              Motivo o Justificación del Retraso *
            </label>
            <textarea
              id="justificacion-textarea"
              name="justificacion_retraso"
              required
              minLength={3}
              rows={3}
              value={justificacionInput}
              onChange={(e) => {
                setJustificacionInput(e.target.value);
                if (justifyError) setJustifyError(null);
              }}
              placeholder="Ej. Tráfico por cierre vial autorizado por supervisión, cita médica..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setJustifyModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={justifyingLoading}
              style={{ backgroundColor: 'var(--primary-color, #2563eb)' }}
              className="px-4 py-2 hover:opacity-95 text-white text-xs font-bold rounded-xl transition shadow disabled:opacity-50"
            >
              {justifyingLoading ? 'Guardando...' : 'Guardar Justificación'}
            </button>
          </div>
        </form>
      </NativeDialog>

      {/* MODAL: CREAR / EDITAR HORARIO */}
      <NativeDialog
        open={scheduleModalOpen}
        onClose={() => setScheduleModalOpen(false)}
        titleId="schedule-modal-title"
        maxWidth="max-w-md"
      >
        <h1 id="schedule-modal-title" className="text-lg font-bold text-slate-900 mb-1">
          {editingSchedule ? 'Editar Horario' : 'Nuevo Horario de Entrada'}
        </h1>
        <p className="text-xs text-slate-500 mb-4">
          Configura la hora límite y los minutos de tolerancia antes de marcar retardo.
        </p>

        {scheduleError && (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
            {scheduleError}
          </div>
        )}

        <form onSubmit={handleSaveSchedule} method="post" className="space-y-4">
          <div>
            <label htmlFor="sched-name" className="block text-xs font-semibold text-slate-700 mb-1">
              Nombre del Horario *
            </label>
            <input
              id="sched-name"
              name="name"
              type="text"
              required
              value={scheduleForm.name}
              onChange={(e) => setScheduleForm({ ...scheduleForm, name: e.target.value })}
              placeholder="Ej. Turno Matutino"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sched-time" className="block text-xs font-semibold text-slate-700 mb-1">
                Hora de Entrada *
              </label>
              <input
                id="sched-time"
                name="entry_time"
                type="time"
                required
                value={scheduleForm.entry_time}
                onChange={(e) => setScheduleForm({ ...scheduleForm, entry_time: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label htmlFor="sched-tol" className="block text-xs font-semibold text-slate-700 mb-1">
                Tolerancia (minutos) *
              </label>
              <input
                id="sched-tol"
                name="tolerance_minutes"
                type="number"
                min="0"
                max="240"
                required
                value={scheduleForm.tolerance_minutes}
                onChange={(e) =>
                  setScheduleForm({ ...scheduleForm, tolerance_minutes: e.target.value })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              id="sched-default"
              name="is_default"
              type="checkbox"
              checked={scheduleForm.is_default}
              onChange={(e) => setScheduleForm({ ...scheduleForm, is_default: e.target.checked })}
              className="w-4 h-4 accent-blue-600 rounded"
            />
            <label htmlFor="sched-default" className="text-xs font-semibold text-slate-700">
              Usar como horario por defecto para empleados sin horario específico
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setScheduleModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingSchedule}
              style={{ backgroundColor: 'var(--primary-color, #2563eb)' }}
              className="px-5 py-2 hover:opacity-95 text-white text-xs font-bold rounded-xl transition shadow disabled:opacity-50"
            >
              {savingSchedule ? 'Guardando...' : 'Guardar Horario'}
            </button>
          </div>
        </form>
      </NativeDialog>

      {/* MODAL: EDITAR EMPLEADO Y HORARIO */}
      <NativeDialog
        open={editEmpModalOpen}
        onClose={() => setEditEmpModalOpen(false)}
        titleId="edit-emp-modal-title"
        maxWidth="max-w-md"
      >
        <h1 id="edit-emp-modal-title" className="text-lg font-bold text-slate-900 mb-1">
          Editar Colaborador y Horario
        </h1>
        <p className="text-xs text-slate-500 mb-4">
          Actualiza los datos generales o el horario de entrada asignado al colaborador.
        </p>

        {editEmpError && (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
            {editEmpError}
          </div>
        )}

        <form onSubmit={handleSaveEmployeeEdit} method="post" className="space-y-3.5">
          <div>
            <label htmlFor="edit-emp-code" className="block text-xs font-semibold text-slate-700 mb-1">
              Código de Empleado / Nómina *
            </label>
            <input
              id="edit-emp-code"
              name="employee_code"
              type="text"
              required
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={editEmpForm.employee_code}
              onChange={(e) =>
                setEditEmpForm({ ...editEmpForm, employee_code: e.target.value })
              }
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-emp-first" className="block text-xs font-semibold text-slate-700 mb-1">
                Nombres *
              </label>
              <input
                id="edit-emp-first"
                name="first_name"
                type="text"
                required
                value={editEmpForm.first_name}
                onChange={(e) =>
                  setEditEmpForm({ ...editEmpForm, first_name: e.target.value })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label htmlFor="edit-emp-last" className="block text-xs font-semibold text-slate-700 mb-1">
                Apellidos *
              </label>
              <input
                id="edit-emp-last"
                name="last_name"
                type="text"
                required
                value={editEmpForm.last_name}
                onChange={(e) =>
                  setEditEmpForm({ ...editEmpForm, last_name: e.target.value })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="edit-emp-sched" className="block text-xs font-semibold text-slate-700 mb-1">
              Horario de Entrada
            </label>
            <select
              id="edit-emp-sched"
              name="horario_id"
              value={editEmpForm.horario_id}
              onChange={(e) => setEditEmpForm({ ...editEmpForm, horario_id: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">
                Usar horario por defecto de la empresa
                {defaultSchedule
                  ? ` (${defaultSchedule.name} - ${formatTimeHHMM(defaultSchedule.entry_time)})`
                  : ''}
              </option>
              {schedules.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({formatTimeHHMM(s.entry_time)} hrs • +{s.tolerance_minutes}m tol.)
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setEditEmpModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingEmpEdit}
              style={{ backgroundColor: 'var(--primary-color, #2563eb)' }}
              className="px-5 py-2 hover:opacity-95 text-white text-xs font-bold rounded-xl transition shadow disabled:opacity-50"
            >
              {savingEmpEdit ? 'Guardando...' : 'Guardar Cambios'}
            </button>
          </div>
        </form>
      </NativeDialog>

      {/* MODAL: ALTA DE NUEVO EMPLEADO */}
      <NativeDialog
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        titleId="create-emp-modal-title"
      >
        <h1 id="create-emp-modal-title" className="text-lg font-bold text-slate-900 mb-1">
          Enrolar Nuevo Colaborador
        </h1>
        <p className="text-xs text-slate-500 mb-4">
          Capture la fotografía frontal de referencia y asigne su horario de entrada.
        </p>

        {createError && (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
            {createError}
          </div>
        )}

        <form onSubmit={handleCreateEmployee} method="post" className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-emp-code" className="block text-xs font-semibold text-slate-700 mb-1">
                Código de Empleado / Nómina *
              </label>
              <input
                id="new-emp-code"
                name="employee_code"
                type="text"
                required
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-blue-500"
                placeholder="ej. EMP-1001"
              />
            </div>

            <div>
              <label htmlFor="new-emp-sched" className="block text-xs font-semibold text-slate-700 mb-1">
                Horario Asignado
              </label>
              <select
                id="new-emp-sched"
                name="horario_id"
                value={newHorarioId}
                onChange={(e) => setNewHorarioId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-blue-500"
              >
                <option value="">
                  Por defecto
                  {defaultSchedule ? ` (${formatTimeHHMM(defaultSchedule.entry_time)})` : ''}
                </option>
                {schedules.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({formatTimeHHMM(s.entry_time)} • +{s.tolerance_minutes}m)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-emp-first" className="block text-xs font-semibold text-slate-700 mb-1">
                Nombres *
              </label>
              <input
                id="new-emp-first"
                name="first_name"
                type="text"
                required
                value={newFirstName}
                onChange={(e) => setNewFirstName(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor="new-emp-last" className="block text-xs font-semibold text-slate-700 mb-1">
                Apellidos *
              </label>
              <input
                id="new-emp-last"
                name="last_name"
                type="text"
                required
                value={newLastName}
                onChange={(e) => setNewLastName(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-2">
              Fotografía de Referencia Biometría *
            </span>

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
              style={{ backgroundColor: 'var(--primary-color, #2563eb)' }}
              className="px-5 py-2 hover:opacity-95 text-white text-xs font-bold rounded-xl transition shadow disabled:opacity-50"
            >
              {createLoading ? 'Procesando Biometría...' : 'Guardar y Enrolar'}
            </button>
          </div>
        </form>
      </NativeDialog>

      {/* MODAL: DAR DE BAJA EMPLEADO */}
      <NativeDialog
        open={showDismissModal && Boolean(selectedEmpForDismiss)}
        onClose={() => setShowDismissModal(false)}
        titleId="dismiss-emp-modal-title"
        maxWidth="max-w-md"
      >
        <h1 id="dismiss-emp-modal-title" className="text-lg font-bold text-slate-900 mb-1">
          Baja de Colaborador
        </h1>
        <p className="text-xs text-slate-500 mb-4">
          Está a punto de dar de baja a{' '}
          <strong className="text-slate-800">{selectedEmpForDismiss?.full_name}</strong>{' '}
          ({selectedEmpForDismiss?.employee_code}). Su historial se conservará intacto y liberará 1 licencia activa.
        </p>

        {dismissError && (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
            {dismissError}
          </div>
        )}

        <form onSubmit={handleDismissEmployee} method="post" className="space-y-4">
          <div>
            <label htmlFor="dismiss-reason-input" className="block text-xs font-semibold text-slate-700 mb-1">
              Motivo de la Baja Laboral *
            </label>
            <textarea
              id="dismiss-reason-input"
              name="dismissal_reason"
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
      </NativeDialog>
    </div>
  );
}
