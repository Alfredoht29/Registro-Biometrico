import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldCheck,
  Building2,
  CreditCard,
  Users,
  Plus,
  Edit3,
  LogOut,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Lock,
  User,
  KeyRound,
  ShieldAlert,
  ExternalLink,
  Search,
  UserCog,
  Trash2,
  Copy,
  Check,
  RotateCcw,
} from 'lucide-react';
import { api, getTokenStorageKey, getUserStorageKey } from '../services/api';
import DefaultLogo from '../components/DefaultLogo';

function formatCurrencyMXN(amount) {
  if (amount === null || amount === undefined) return 'Por cotización';
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0,
  }).format(amount);
}

function getBaseDomainFromHost() {
  const host = window.location.hostname.toLowerCase();
  if (host.startsWith('adminchecador.')) {
    return host.slice('adminchecador.'.length) || 'dominio.com';
  }
  return 'dominio.com';
}

function NativeModal({ open, onClose, titleId, children, maxWidth = 'max-w-lg' }) {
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
      {open && <div className="p-6 max-h-[88vh] overflow-y-auto">{children}</div>}
    </dialog>
  );
}

export function SuperAdminLoginPage({ onLoginSuccess, sessionExpiredMsg }) {
  const [username, setUsername] = useState('superadmin');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState(sessionExpiredMsg || null);

  useEffect(() => {
    if (sessionExpiredMsg) {
      setErrorMessage(sessionExpiredMsg);
    }
  }, [sessionExpiredMsg]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage(null);
    setLoading(true);
    try {
      const data = await api.login(username, password);
      localStorage.setItem(getTokenStorageKey(), data.access_token);
      localStorage.setItem(getUserStorageKey(), data.username);
      if (onLoginSuccess) onLoginSuccess(data.username);
    } catch (err) {
      setErrorMessage(err.message || 'Credenciales de SuperAdmin inválidas.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 font-sans select-none">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 sm:p-8">
        <div className="text-center mb-6">
          <div className="inline-flex p-3 bg-indigo-600/20 text-indigo-400 rounded-2xl border border-indigo-500/30 mb-3">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Consola SuperAdmin</h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Gestión Global de Empresas, Planes y Licencias SaaS
          </p>
        </div>

        <form onSubmit={handleSubmit} method="post" className="space-y-4">
          {errorMessage && (
            <div
              role="status"
              aria-live="polite"
              className="p-3 bg-rose-500/20 border border-rose-500/40 text-rose-300 rounded-xl text-xs flex items-center gap-2"
            >
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div>
            <label htmlFor="sa-username" className="block text-xs font-semibold text-slate-300 mb-1">
              Usuario SuperAdmin *
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                id="sa-username"
                name="username"
                type="text"
                required
                autoComplete="username"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                className="w-full pl-9 pr-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="sa-password" className="block text-xs font-semibold text-slate-300 mb-1">
              Contraseña (.env) *
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                id="sa-password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                className="w-full pl-9 pr-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="••••••••"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl transition shadow-lg flex items-center justify-center gap-2 text-sm disabled:opacity-50"
          >
            <Lock className="w-4 h-4" />
            <span>{loading ? 'Validando acceso...' : 'Entrar a SuperAdmin'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}

export default function SuperAdminDashboardPage({ onLogout }) {
  const [plans, setPlans] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [feedback, setFeedback] = useState(null);

  // Modal Nueva / Editar Empresa
  const [companyModalOpen, setCompanyModalOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState(null);
  const [companyForm, setCompanyForm] = useState({
    name: '',
    subdomain: '',
    logo_url: '',
    primary_color: '#2563eb',
    is_active: true,
    plan_id: '',
    custom_employee_limit: '',
    custom_price_mxn: '',
  });
  const [savingCompany, setSavingCompany] = useState(false);
  const [companyFormError, setCompanyFormError] = useState(null);

  // Modal Suscripción / Cambio de Plan
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [selectedCompanyForSub, setSelectedCompanyForSub] = useState(null);
  const [subForm, setSubForm] = useState({
    plan_id: '',
    status: 'ACTIVE',
    custom_employee_limit: '',
    custom_price_mxn: '',
    ends_at: '',
  });
  const [savingSub, setSavingSub] = useState(false);
  const [subFormError, setSubFormError] = useState(null);

  // Modal Gestión de Cuentas Admin por Tenant
  const [adminsModalOpen, setAdminsModalOpen] = useState(false);
  const [selectedCompanyForAdmins, setSelectedCompanyForAdmins] = useState(null);
  const [tenantAdmins, setTenantAdmins] = useState([]);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [adminsError, setAdminsError] = useState(null);
  const [newAdminUsername, setNewAdminUsername] = useState('');
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [resettingAdminId, setResettingAdminId] = useState(null);
  const [confirmDeleteAdmin, setConfirmDeleteAdmin] = useState(null);
  const [deletingAdmin, setDeletingAdmin] = useState(false);
  const [tempPasswordInfo, setTempPasswordInfo] = useState(null);
  const [copiedTempPass, setCopiedTempPass] = useState(false);

  const baseDomain = getBaseDomainFromHost();
  const portSuffix = window.location.port ? `:${window.location.port}` : '';

  const loadAll = async () => {
    setLoading(true);
    try {
      const [plansData, companiesData] = await Promise.all([
        api.getSuperAdminPlans(),
        api.getSuperAdminCompanies(),
      ]);
      setPlans(plansData || []);
      setCompanies(companiesData || []);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Error cargando datos de SuperAdmin.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const selectedCreatePlan = plans.find((p) => String(p.id) === String(companyForm.plan_id)) || null;
  const isCreateEnterprise =
    selectedCreatePlan &&
    selectedCreatePlan.employee_limit === null &&
    selectedCreatePlan.price_mxn === null;

  const selectedSubPlan = plans.find((p) => String(p.id) === String(subForm.plan_id)) || null;
  const isSubEnterprise =
    selectedSubPlan &&
    selectedSubPlan.employee_limit === null &&
    selectedSubPlan.price_mxn === null;

  const openCreateCompanyModal = () => {
    const defaultPlanId = plans.length > 0 ? String(plans[0].id) : '';
    setEditingCompany(null);
    setCompanyFormError(null);
    setCompanyForm({
      name: '',
      subdomain: '',
      logo_url: '',
      primary_color: '#2563eb',
      is_active: true,
      plan_id: defaultPlanId,
      custom_employee_limit: '',
      custom_price_mxn: '',
    });
    setCompanyModalOpen(true);
  };

  const openEditCompanyModal = (comp) => {
    setEditingCompany(comp);
    setCompanyFormError(null);
    setCompanyForm({
      name: comp.name || '',
      subdomain: comp.subdomain || '',
      logo_url: comp.logo_url || '',
      primary_color: comp.primary_color || '#2563eb',
      is_active: comp.is_active,
      plan_id: comp.subscription ? String(comp.subscription.plan_id) : '',
      custom_employee_limit: '',
      custom_price_mxn: '',
    });
    setCompanyModalOpen(true);
  };

  const openSubscriptionModal = (comp) => {
    const sub = comp.subscription;
    setSelectedCompanyForSub(comp);
    setSubFormError(null);
    setSubForm({
      plan_id: sub ? String(sub.plan_id) : plans[0] ? String(plans[0].id) : '',
      status: sub ? sub.status : 'ACTIVE',
      custom_employee_limit:
        sub && sub.custom_employee_limit !== null && sub.custom_employee_limit !== undefined
          ? String(sub.custom_employee_limit)
          : '',
      custom_price_mxn:
        sub && sub.custom_price_mxn !== null && sub.custom_price_mxn !== undefined
          ? String(sub.custom_price_mxn)
          : '',
      ends_at: sub && sub.ends_at ? sub.ends_at.slice(0, 10) : '',
    });
    setSubModalOpen(true);
  };

  const handleSaveCompany = async (e) => {
    e.preventDefault();
    setSavingCompany(true);
    setCompanyFormError(null);
    try {
      if (editingCompany) {
        await api.updateSuperAdminCompany(editingCompany.id, {
          name: companyForm.name.trim(),
          subdomain: companyForm.subdomain.trim().toLowerCase(),
          logo_url: companyForm.logo_url.trim(),
          primary_color: companyForm.primary_color,
          is_active: companyForm.is_active,
        });
        setFeedback({ type: 'success', text: `Empresa "${companyForm.name.trim()}" actualizada.` });
      } else {
        await api.createSuperAdminCompany({
          name: companyForm.name.trim(),
          subdomain: companyForm.subdomain.trim().toLowerCase(),
          logo_url: companyForm.logo_url.trim(),
          primary_color: companyForm.primary_color,
          is_active: companyForm.is_active,
          plan_id: Number(companyForm.plan_id),
          custom_employee_limit:
            isCreateEnterprise && companyForm.custom_employee_limit !== ''
              ? Number(companyForm.custom_employee_limit)
              : null,
          custom_price_mxn:
            isCreateEnterprise && companyForm.custom_price_mxn !== ''
              ? Number(companyForm.custom_price_mxn)
              : null,
        });
        setFeedback({
          type: 'success',
          text: `Empresa "${companyForm.name.trim()}" creada con subdominio "${companyForm.subdomain.trim().toLowerCase()}".`,
        });
      }
      setCompanyModalOpen(false);
      await loadAll();
    } catch (err) {
      setCompanyFormError(err.message || 'No se pudo guardar la empresa.');
    } finally {
      setSavingCompany(false);
    }
  };

  const handleSaveSubscription = async (e) => {
    e.preventDefault();
    if (!selectedCompanyForSub) return;
    setSavingSub(true);
    setSubFormError(null);
    try {
      await api.updateSuperAdminSubscription(selectedCompanyForSub.id, {
        plan_id: Number(subForm.plan_id),
        status: subForm.status,
        custom_employee_limit:
          isSubEnterprise && subForm.custom_employee_limit !== ''
            ? Number(subForm.custom_employee_limit)
            : null,
        custom_price_mxn:
          isSubEnterprise && subForm.custom_price_mxn !== ''
            ? Number(subForm.custom_price_mxn)
            : null,
        ends_at: subForm.ends_at ? `${subForm.ends_at}T23:59:59` : null,
      });
      setSubModalOpen(false);
      setFeedback({
        type: 'success',
        text: `Suscripción actualizada para "${selectedCompanyForSub.name}".`,
      });
      await loadAll();
    } catch (err) {
      setSubFormError(err.message || 'No se pudo actualizar la suscripción.');
    } finally {
      setSavingSub(false);
    }
  };

  // --- Gestión de Cuentas Admin por Tenant ---
  const loadTenantAdmins = async (empresaId) => {
    setLoadingAdmins(true);
    setAdminsError(null);
    try {
      const list = await api.getTenantAdmins(empresaId);
      setTenantAdmins(list || []);
    } catch (err) {
      setAdminsError(err.message || 'No se pudieron cargar las cuentas de administrador.');
    } finally {
      setLoadingAdmins(false);
    }
  };

  const openAdminsModal = async (comp) => {
    setSelectedCompanyForAdmins(comp);
    setNewAdminUsername('');
    setAdminsError(null);
    setTempPasswordInfo(null);
    setConfirmDeleteAdmin(null);
    setCopiedTempPass(false);
    setAdminsModalOpen(true);
    await loadTenantAdmins(comp.id);
  };

  const handleCreateTenantAdmin = async (e) => {
    e.preventDefault();
    if (!selectedCompanyForAdmins || !newAdminUsername.trim()) return;
    setCreatingAdmin(true);
    setAdminsError(null);
    try {
      const created = await api.createTenantAdmin(
        selectedCompanyForAdmins.id,
        newAdminUsername.trim()
      );
      setNewAdminUsername('');
      setTempPasswordInfo({
        username: created.username,
        temporary_password: created.temporary_password,
        mode: 'created',
      });
      setCopiedTempPass(false);
      await loadTenantAdmins(selectedCompanyForAdmins.id);
    } catch (err) {
      setAdminsError(err.message || 'No se pudo crear la cuenta de administrador.');
    } finally {
      setCreatingAdmin(false);
    }
  };

  const handleResetTenantAdminPassword = async (admin) => {
    if (!selectedCompanyForAdmins) return;
    setResettingAdminId(admin.id);
    setAdminsError(null);
    try {
      const res = await api.resetTenantAdminPassword(selectedCompanyForAdmins.id, admin.id);
      setTempPasswordInfo({
        username: res.username,
        temporary_password: res.temporary_password,
        mode: 'reset',
      });
      setCopiedTempPass(false);
      await loadTenantAdmins(selectedCompanyForAdmins.id);
    } catch (err) {
      setAdminsError(err.message || 'No se pudo resetear la contraseña.');
    } finally {
      setResettingAdminId(null);
    }
  };

  const handleConfirmDeleteTenantAdmin = async () => {
    if (!selectedCompanyForAdmins || !confirmDeleteAdmin) return;
    setDeletingAdmin(true);
    setAdminsError(null);
    try {
      await api.deleteTenantAdmin(selectedCompanyForAdmins.id, confirmDeleteAdmin.id);
      setConfirmDeleteAdmin(null);
      await loadTenantAdmins(selectedCompanyForAdmins.id);
    } catch (err) {
      setAdminsError(err.message || 'No se pudo eliminar la cuenta de administrador.');
    } finally {
      setDeletingAdmin(false);
    }
  };

  const handleCopyTempPassword = async () => {
    if (!tempPasswordInfo?.temporary_password) return;
    try {
      await navigator.clipboard.writeText(tempPasswordInfo.temporary_password);
      setCopiedTempPass(true);
      setTimeout(() => setCopiedTempPass(false), 2500);
    } catch {
      // fallback silencioso si el navegador bloquea clipboard
    }
  };

  const filteredCompanies = companies.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return c.name.toLowerCase().includes(q) || c.subdomain.toLowerCase().includes(q);
  });

  const totalActiveCompanies = companies.filter((c) => c.is_active).length;
  const totalActiveLicenses = companies.reduce((acc, c) => acc + (c.active_employees_count || 0), 0);
  const totalEstimatedMRR = companies.reduce((acc, c) => {
    if (!c.is_active || !c.subscription || c.subscription.status !== 'ACTIVE') return acc;
    return acc + (c.subscription.effective_price_mxn || 0);
  }, 0);

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans text-slate-800">
      {/* Navbar SuperAdmin */}
      <nav className="bg-slate-950 text-white border-b border-slate-800 sticky top-0 z-30 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <DefaultLogo className="h-9 w-9 text-indigo-400" />
            <div>
              <span className="font-bold text-base sm:text-lg tracking-tight block">
                SuperAdmin • Multi-Tenant SaaS
              </span>
              <span className="text-[10px] sm:text-xs text-slate-400 block -mt-1 font-mono">
                Control de Empresas, Planes y Licencias Activas
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={loadAll}
              disabled={loading}
              className="inline-flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg border border-slate-700 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>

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

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 flex-1">
        {/* Resumen Global KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center gap-3.5">
            <div className="p-3 rounded-xl bg-indigo-50 text-indigo-600">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs text-slate-500 font-medium block">Empresas Activas</span>
              <span className="text-2xl font-bold text-slate-900">
                {totalActiveCompanies} <span className="text-sm font-normal text-slate-400">/ {companies.length}</span>
              </span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center gap-3.5">
            <div className="p-3 rounded-xl bg-emerald-50 text-emerald-600">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs text-slate-500 font-medium block">Licencias Biométricas en Uso</span>
              <span className="text-2xl font-bold text-slate-900">{totalActiveLicenses}</span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center gap-3.5">
            <div className="p-3 rounded-xl bg-blue-50 text-blue-600">
              <CreditCard className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs text-slate-500 font-medium block">Facturación Mensual Activa</span>
              <span className="text-2xl font-bold text-slate-900">
                {formatCurrencyMXN(totalEstimatedMRR)}
              </span>
            </div>
          </div>
        </div>

        {/* Catálogo de Planes Seeded */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900 mb-3">Catálogo de Planes Disponibles</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {plans.map((plan) => (
              <div
                key={plan.id}
                className="border border-slate-200 bg-slate-50/70 rounded-xl p-3 flex flex-col justify-between"
              >
                <span className="text-xs font-bold text-slate-900">{plan.name}</span>
                <span className="text-sm font-extrabold text-indigo-600 mt-1">
                  {formatCurrencyMXN(plan.price_mxn)}
                </span>
                <span className="text-[11px] text-slate-500 mt-0.5">
                  {plan.employee_limit ? `Hasta ${plan.employee_limit} activos` : 'Límite a medida'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Gestión de Empresas y Suscripciones */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Empresas y Suscripciones</h2>
              <p className="text-xs text-slate-500">
                Administra subdominios, planes comerciales y monitoreo de licencias activas por cliente
              </p>
            </div>

            <button
              type="button"
              onClick={openCreateCompanyModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-xs sm:text-sm shadow transition self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Registrar Nueva Empresa</span>
            </button>
          </div>

          {feedback && (
            <div
              role="status"
              aria-live="polite"
              className={`mb-4 p-3 rounded-xl text-xs flex items-center justify-between gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border border-rose-200 text-rose-700'
              }`}
            >
              <div className="flex items-center gap-2">
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-xs font-semibold underline opacity-75 hover:opacity-100"
              >
                Cerrar
              </button>
            </div>
          )}

          <search className="mb-4 block">
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
              <input
                type="search"
                aria-label="Buscar empresa o subdominio"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrar por nombre o subdominio..."
                className="w-full pl-9 pr-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </search>

          <div
            tabIndex={0}
            role="region"
            aria-label="Listado de empresas registradas"
            className="overflow-x-auto rounded-xl border border-slate-200"
          >
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 sticky top-0 z-10">
                <tr>
                  <th scope="col" className="py-3 px-4">Empresa</th>
                  <th scope="col" className="py-3 px-4">Subdominio</th>
                  <th scope="col" className="py-3 px-4">Plan y Tarifa</th>
                  <th scope="col" className="py-3 px-4">Uso de Licencias</th>
                  <th scope="col" className="py-3 px-4">Estado</th>
                  <th scope="col" className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan="6" className="py-10 text-center text-slate-400">
                      Cargando empresas...
                    </td>
                  </tr>
                ) : filteredCompanies.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="py-10 text-center text-slate-400">
                      No se encontraron empresas coincidentes.
                    </td>
                  </tr>
                ) : (
                  filteredCompanies.map((comp) => {
                    const sub = comp.subscription;
                    const limit = sub ? sub.effective_employee_limit : null;
                    const active = comp.active_employees_count || 0;
                    const atLimit = limit !== null && active >= limit;
                    const tenantUrl = `${window.location.protocol}//${comp.subdomain}.${baseDomain}${portSuffix}`;

                    return (
                      <tr key={comp.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="w-3 h-3 rounded-full shrink-0 border border-slate-300"
                              style={{ backgroundColor: comp.primary_color || '#2563eb' }}
                              aria-hidden="true"
                            />
                            <div>
                              <div className="font-bold text-slate-900">{comp.name}</div>
                              <div className="text-[11px] text-slate-400">
                                Alta: {new Date(comp.created_at).toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City' })}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 font-mono text-xs">
                          <a
                            href={tenantUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-500 font-semibold"
                          >
                            <span>{comp.subdomain}.{baseDomain}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </td>

                        <td className="py-3.5 px-4">
                          {sub ? (
                            <div>
                              <span className="font-bold text-slate-900 block">{sub.plan_name}</span>
                              <span className="text-xs text-slate-500">
                                {formatCurrencyMXN(sub.effective_price_mxn)} / mes
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Sin plan</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold font-mono ${
                                atLimit
                                  ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                  : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              }`}
                            >
                              {limit !== null ? `${active} / ${limit} activas` : `${active} activas (Sin tope)`}
                            </span>
                          </div>
                          {comp.dismissed_employees_count > 0 && (
                            <span className="text-[11px] text-slate-400 block mt-0.5">
                              +{comp.dismissed_employees_count} bajas históricas (sin costo)
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex flex-col gap-1 items-start">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                comp.is_active
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {comp.is_active ? 'Empresa Activa' : 'Inactiva'}
                            </span>
                            {sub && (
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  sub.status === 'ACTIVE'
                                    ? 'bg-blue-50 text-blue-700'
                                    : 'bg-rose-100 text-rose-700'
                                }`}
                              >
                                Suscripción: {sub.status}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openAdminsModal(comp)}
                              className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1"
                              title="Gestionar cuentas de administrador del tenant"
                            >
                              <UserCog className="w-3.5 h-3.5" />
                              <span>Admins</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openSubscriptionModal(comp)}
                              className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>Plan</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditCompanyModal(comp)}
                              className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Editar</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* MODAL CREAR / EDITAR EMPRESA */}
      <NativeModal
        open={companyModalOpen}
        onClose={() => setCompanyModalOpen(false)}
        titleId="sa-company-modal-title"
      >
        <h1 id="sa-company-modal-title" className="text-lg font-bold text-slate-900 mb-1">
          {editingCompany ? 'Editar Empresa' : 'Registrar Nueva Empresa'}
        </h1>
        <p className="text-xs text-slate-500 mb-4">
          {editingCompany
            ? 'Actualiza la identidad corporativa, subdominio o disponibilidad del tenant.'
            : 'Crea el tenant, asigna su subdominio único y activa su plan comercial.'}
        </p>

        {companyFormError && (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
            {companyFormError}
          </div>
        )}

        <form onSubmit={handleSaveCompany} method="post" className="space-y-3.5">
          <div>
            <label htmlFor="comp-name" className="block text-xs font-semibold text-slate-700 mb-1">
              Nombre de la Empresa *
            </label>
            <input
              id="comp-name"
              name="name"
              type="text"
              required
              value={companyForm.name}
              onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="Ej. Industrias del Bajío S.A."
            />
          </div>

          <div>
            <label htmlFor="comp-subdomain" className="block text-xs font-semibold text-slate-700 mb-1">
              Subdominio Único * (ej. <code>bajio</code> → <code>bajio.{baseDomain}</code>)
            </label>
            <input
              id="comp-subdomain"
              name="subdomain"
              type="text"
              required
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={companyForm.subdomain}
              onChange={(e) =>
                setCompanyForm({
                  ...companyForm,
                  subdomain: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''),
                })
              }
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="bajio"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="comp-logo" className="block text-xs font-semibold text-slate-700 mb-1">
                URL del Logotipo (opcional)
              </label>
              <input
                id="comp-logo"
                name="logo_url"
                type="url"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={companyForm.logo_url}
                onChange={(e) => setCompanyForm({ ...companyForm, logo_url: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="https://..."
              />
            </div>

            <div>
              <label htmlFor="comp-color" className="block text-xs font-semibold text-slate-700 mb-1">
                Color Primario
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="comp-color"
                  name="primary_color"
                  type="color"
                  value={companyForm.primary_color}
                  onChange={(e) => setCompanyForm({ ...companyForm, primary_color: e.target.value })}
                  className="h-9 w-12 rounded-lg border border-slate-200 cursor-pointer p-0.5"
                />
                <span className="text-xs font-mono text-slate-600">{companyForm.primary_color}</span>
              </div>
            </div>
          </div>

          {!editingCompany && (
            <>
              <div>
                <label htmlFor="comp-plan" className="block text-xs font-semibold text-slate-700 mb-1">
                  Plan Inicial *
                </label>
                <select
                  id="comp-plan"
                  name="plan_id"
                  required
                  value={companyForm.plan_id}
                  onChange={(e) => setCompanyForm({ ...companyForm, plan_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} —{' '}
                      {p.employee_limit
                        ? `${p.employee_limit} empleados / ${formatCurrencyMXN(p.price_mxn)}`
                        : 'Cotización personalizada'}
                    </option>
                  ))}
                </select>
              </div>

              {isCreateEnterprise && (
                <div className="grid grid-cols-2 gap-3 p-3 bg-indigo-50/60 border border-indigo-100 rounded-xl">
                  <div>
                    <label htmlFor="comp-cust-limit" className="block text-xs font-semibold text-indigo-900 mb-1">
                      Límite de Empleados (Cotizado)
                    </label>
                    <input
                      id="comp-cust-limit"
                      name="custom_employee_limit"
                      type="number"
                      min="1"
                      value={companyForm.custom_employee_limit}
                      onChange={(e) =>
                        setCompanyForm({ ...companyForm, custom_employee_limit: e.target.value })
                      }
                      placeholder="Vacío = ilimitado"
                      className="w-full px-3 py-1.5 bg-white border border-indigo-200 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="comp-cust-price" className="block text-xs font-semibold text-indigo-900 mb-1">
                      Precio Mensual MXN
                    </label>
                    <input
                      id="comp-cust-price"
                      name="custom_price_mxn"
                      type="number"
                      min="0"
                      step="0.01"
                      value={companyForm.custom_price_mxn}
                      onChange={(e) =>
                        setCompanyForm({ ...companyForm, custom_price_mxn: e.target.value })
                      }
                      placeholder="Ej. 5500"
                      className="w-full px-3 py-1.5 bg-white border border-indigo-200 rounded-lg text-sm"
                    />
                  </div>
                </div>
              )}
            </>
          )}

          <div className="flex items-center gap-2 pt-1">
            <input
              id="comp-active"
              name="is_active"
              type="checkbox"
              checked={companyForm.is_active}
              onChange={(e) => setCompanyForm({ ...companyForm, is_active: e.target.checked })}
              className="w-4 h-4 accent-indigo-600 rounded"
            />
            <label htmlFor="comp-active" className="text-xs font-semibold text-slate-700">
              Empresa activa (permitir acceso al kiosko y panel administrativo)
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setCompanyModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingCompany}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl transition shadow disabled:opacity-50"
            >
              {savingCompany ? 'Guardando...' : editingCompany ? 'Guardar Cambios' : 'Crear Empresa'}
            </button>
          </div>
        </form>
      </NativeModal>

      {/* MODAL CAMBIO DE PLAN / SUSCRIPCIÓN */}
      <NativeModal
        open={subModalOpen}
        onClose={() => setSubModalOpen(false)}
        titleId="sa-sub-modal-title"
      >
        <h1 id="sa-sub-modal-title" className="text-lg font-bold text-slate-900 mb-1">
          Suscripción y Plan Comercial
        </h1>
        <p className="text-xs text-slate-500 mb-4">
          Empresa: <strong className="text-slate-800">{selectedCompanyForSub?.name}</strong> (
          {selectedCompanyForSub?.active_employees_count || 0} licencias en uso actualmente)
        </p>

        {subFormError && (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
            {subFormError}
          </div>
        )}

        <form onSubmit={handleSaveSubscription} method="post" className="space-y-3.5">
          <div>
            <label htmlFor="sub-plan" className="block text-xs font-semibold text-slate-700 mb-1">
              Plan Asignado *
            </label>
            <select
              id="sub-plan"
              name="plan_id"
              required
              value={subForm.plan_id}
              onChange={(e) => setSubForm({ ...subForm, plan_id: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} —{' '}
                  {p.employee_limit
                    ? `${p.employee_limit} emp / ${formatCurrencyMXN(p.price_mxn)}`
                    : 'Por cotización'}
                </option>
              ))}
            </select>
          </div>

          {isSubEnterprise && (
            <div className="grid grid-cols-2 gap-3 p-3 bg-indigo-50/60 border border-indigo-100 rounded-xl">
              <div>
                <label htmlFor="sub-cust-limit" className="block text-xs font-semibold text-indigo-900 mb-1">
                  Límite Empleados Custom
                </label>
                <input
                  id="sub-cust-limit"
                  name="custom_employee_limit"
                  type="number"
                  min="1"
                  value={subForm.custom_employee_limit}
                  onChange={(e) => setSubForm({ ...subForm, custom_employee_limit: e.target.value })}
                  placeholder="Vacío = sin límite"
                  className="w-full px-3 py-1.5 bg-white border border-indigo-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label htmlFor="sub-cust-price" className="block text-xs font-semibold text-indigo-900 mb-1">
                  Precio Custom MXN
                </label>
                <input
                  id="sub-cust-price"
                  name="custom_price_mxn"
                  type="number"
                  min="0"
                  step="0.01"
                  value={subForm.custom_price_mxn}
                  onChange={(e) => setSubForm({ ...subForm, custom_price_mxn: e.target.value })}
                  placeholder="Ej. 6500"
                  className="w-full px-3 py-1.5 bg-white border border-indigo-200 rounded-lg text-sm"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sub-status" className="block text-xs font-semibold text-slate-700 mb-1">
                Estado de Suscripción *
              </label>
              <select
                id="sub-status"
                name="status"
                value={subForm.status}
                onChange={(e) => setSubForm({ ...subForm, status: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="ACTIVE">ACTIVE (Activa)</option>
                <option value="SUSPENDED">SUSPENDED (Suspendida)</option>
              </select>
            </div>

            <div>
              <label htmlFor="sub-ends" className="block text-xs font-semibold text-slate-700 mb-1">
                Vencimiento (opcional)
              </label>
              <input
                id="sub-ends"
                name="ends_at"
                type="date"
                value={subForm.ends_at}
                onChange={(e) => setSubForm({ ...subForm, ends_at: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setSubModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingSub}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl transition shadow disabled:opacity-50"
            >
              {savingSub ? 'Actualizando...' : 'Actualizar Suscripción'}
            </button>
          </div>
        </form>
      </NativeModal>

      {/* MODAL GESTIÓN DE CUENTAS ADMIN POR TENANT */}
      <NativeModal
        open={adminsModalOpen}
        onClose={() => setAdminsModalOpen(false)}
        titleId="sa-admins-modal-title"
        maxWidth="max-w-2xl"
      >
        <h1 id="sa-admins-modal-title" className="text-lg font-bold text-slate-900 mb-1 flex items-center gap-2">
          <UserCog className="w-5 h-5 text-indigo-600" />
          <span>Administradores del Tenant</span>
        </h1>
        <p className="text-xs text-slate-500 mb-4">
          Empresa: <strong className="text-slate-800">{selectedCompanyForAdmins?.name}</strong> (
          <code>{selectedCompanyForAdmins?.subdomain}.{baseDomain}</code>)
        </p>

        {adminsError && (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
            {adminsError}
          </div>
        )}

        {/* Contraseña Temporal Generada (única vez) */}
        {tempPasswordInfo && (
          <div className="mb-4 p-4 bg-amber-50 border border-amber-300 rounded-xl space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-amber-900">
                {tempPasswordInfo.mode === 'created'
                  ? `Admin "${tempPasswordInfo.username}" creado — Contraseña temporal`
                  : `Contraseña reseteada para "${tempPasswordInfo.username}" (sesiones previas invalidadas)`}
              </span>
              <button
                type="button"
                onClick={() => setTempPasswordInfo(null)}
                className="text-[11px] font-semibold text-amber-800 underline"
              >
                Ocultar
              </button>
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 px-3 py-2 bg-white border border-amber-200 rounded-lg font-mono text-sm font-bold text-slate-900 select-all">
                {tempPasswordInfo.temporary_password}
              </code>
              <button
                type="button"
                onClick={handleCopyTempPassword}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold rounded-lg transition shadow-sm"
              >
                {copiedTempPass ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedTempPass ? 'Copiada' : 'Copiar'}</span>
              </button>
            </div>
            <p className="text-[11px] text-amber-800">
              Entrega esta contraseña al cliente. Solo se muestra una vez y deberá cambiarla obligatoriamente al iniciar sesión.
            </p>
          </div>
        )}

        {/* Formulario Crear Admin */}
        <form onSubmit={handleCreateTenantAdmin} className="flex flex-col sm:flex-row gap-2 mb-5">
          <input
            type="text"
            required
            minLength={2}
            maxLength={80}
            value={newAdminUsername}
            onChange={(e) => setNewAdminUsername(e.target.value)}
            placeholder="Nuevo usuario admin (ej. admin.rh)"
            className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={creatingAdmin}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-bold rounded-xl transition shadow disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{creatingAdmin ? 'Creando...' : 'Crear Admin'}</span>
          </button>
        </form>

        {/* Confirmación de Eliminación */}
        {confirmDeleteAdmin && (
          <div className="mb-4 p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-rose-800">
              <strong>¿Eliminar cuenta "{confirmDeleteAdmin.username}"?</strong>
              <span className="block text-[11px] opacity-90">
                Se revocará su acceso inmediatamente y no podrá volver a iniciar sesión.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDeleteAdmin(null)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteTenantAdmin}
                disabled={deletingAdmin}
                className="px-3 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-lg disabled:opacity-50"
              >
                {deletingAdmin ? 'Eliminando...' : 'Confirmar Eliminación'}
              </button>
            </div>
          </div>
        )}

        {/* Listado de Admins */}
        <div className="rounded-xl border border-slate-200 overflow-hidden mb-4">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Usuario</th>
                <th className="py-2.5 px-3">Estado</th>
                <th className="py-2.5 px-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingAdmins ? (
                <tr>
                  <td colSpan="3" className="py-6 text-center text-slate-400">
                    Cargando cuentas de administrador...
                  </td>
                </tr>
              ) : tenantAdmins.length === 0 ? (
                <tr>
                  <td colSpan="3" className="py-6 text-center text-slate-400">
                    Esta empresa aún no tiene cuentas de administrador. Crea una arriba.
                  </td>
                </tr>
              ) : (
                tenantAdmins.map((adm) => (
                  <tr key={adm.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-bold text-slate-900 font-mono">
                      {adm.username}
                    </td>
                    <td className="py-2.5 px-3">
                      {adm.must_change_password ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                          Cambio obligatorio pendiente
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          Activa
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleResetTenantAdminPassword(adm)}
                          disabled={resettingAdminId === adm.id}
                          className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>
                            {resettingAdminId === adm.id ? 'Reseteando...' : 'Resetear Contraseña'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAdmin(adm)}
                          className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Eliminar Admin</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setAdminsModalOpen(false)}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
          >
            Cerrar
          </button>
        </div>
      </NativeModal>
    </div>
  );
}
