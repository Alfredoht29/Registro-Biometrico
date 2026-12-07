/**
 * Capa de Servicios API para el Frontend (Kiosko + Panel Admin Tenant + Consola SuperAdmin)
 * Incluye normalización estricta de errores para mostrar siempre mensajes claros en español.
 */

const API_BASE = '/api';

export function isSuperAdminHost() {
  if (typeof window === 'undefined') return false;
  return window.location.hostname.toLowerCase().startsWith('adminchecador.');
}

export function getTokenStorageKey() {
  return isSuperAdminHost() ? 'superadmin_token' : 'admin_token';
}

export function getUserStorageKey() {
  return isSuperAdminHost() ? 'superadmin_user' : 'admin_user';
}

const FIELD_NAMES_ES = {
  frame_frontal: 'fotografía frontal',
  frame_giro: 'fotografía de giro (prueba de vida)',
  expected_direction: 'dirección de prueba de vida',
  image_base64: 'fotografía del rostro',
  employee_code: 'código de empleado',
  first_name: 'nombres',
  last_name: 'apellidos',
  dismissal_reason: 'motivo de la baja',
  justificacion_retraso: 'justificación de retraso',
  username: 'usuario',
  password: 'contraseña',
  new_password: 'nueva contraseña',
  master_recovery_password: 'contraseña maestra de recuperación',
  company_name: 'nombre de la empresa',
  name: 'nombre',
  subdomain: 'subdominio',
  entry_time: 'hora de entrada',
  tolerance_minutes: 'minutos de tolerancia',
  logo_url: 'URL del logotipo',
  primary_color: 'color primario',
  year: 'año',
  month: 'mes',
};

function getAuthHeader() {
  const token = localStorage.getItem(getTokenStorageKey());
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function getStatusFallbackMessage(status) {
  switch (status) {
    case 400:
      return 'No se pudo procesar la solicitud. Revisa los datos capturados e intenta de nuevo.';
    case 401:
      return 'Tu sesión administrativa ha expirado o las credenciales son incorrectas.';
    case 403:
      return 'No tienes permisos para realizar esta acción o se alcanzó el límite de tu suscripción.';
    case 404:
      return 'No se encontró el recurso solicitado.';
    case 413:
      return 'La fotografía es demasiado pesada. Intenta con una imagen más ligera.';
    case 422:
      return 'Algunos campos requeridos están incompletos o tienen un formato no válido.';
    case 500:
    case 502:
    case 503:
    case 504:
      return 'El servidor está ocupado o en mantenimiento temporal. Intenta en unos segundos.';
    default:
      return 'Ocurrió un inconveniente al comunicarse con el servidor.';
  }
}

function formatValidationItem(item) {
  if (!item) return '';
  if (typeof item === 'string') return item;
  if (typeof item === 'object') {
    const loc = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : '';
    const fieldLabel = FIELD_NAMES_ES[loc] || loc || 'campo';

    if (item.type === 'missing') {
      return `Falta completar el campo '${fieldLabel}'.`;
    }
    if (item.type === 'string_too_short') {
      const minLen = item.ctx?.min_length || 2;
      return `El campo '${fieldLabel}' debe tener al menos ${minLen} caracteres.`;
    }
    if (typeof item.msg === 'string') {
      return loc ? `Revisa el campo '${fieldLabel}'.` : item.msg;
    }
    if (typeof item.message === 'string') {
      return item.message;
    }
  }
  return '';
}

function normalizeErrorDetail(errorData, status) {
  const fallback = getStatusFallbackMessage(status);
  if (!errorData) return fallback;

  if (typeof errorData === 'string') {
    return errorData.trim() || fallback;
  }

  const rawDetail = errorData.detail ?? errorData.message ?? errorData.error;

  if (typeof rawDetail === 'string' && rawDetail.trim()) {
    return rawDetail.trim();
  }

  if (Array.isArray(rawDetail)) {
    const formatted = rawDetail
      .map(formatValidationItem)
      .filter(Boolean);
    if (formatted.length > 0) {
      return [...new Set(formatted)].join(' ');
    }
    return fallback;
  }

  if (rawDetail && typeof rawDetail === 'object') {
    const single = formatValidationItem(rawDetail);
    if (single) return single;
  }

  return fallback;
}

async function safeFetch(url, options) {
  try {
    return await fetch(url, options);
  } catch (_networkErr) {
    throw new Error(
      'No se pudo conectar con el servidor biométrico. Verifica tu conexión de red e intenta nuevamente.'
    );
  }
}

async function handleResponse(response) {
  if (!response.ok) {
    let errorDetail = getStatusFallbackMessage(response.status);
    try {
      const errorData = await response.json();
      errorDetail = normalizeErrorDetail(errorData, response.status);
    } catch (_parseErr) {
      errorDetail = getStatusFallbackMessage(response.status);
    }

    if (response.status === 401 && window.location.pathname.startsWith('/admin')) {
      localStorage.removeItem(getTokenStorageKey());
      localStorage.removeItem(getUserStorageKey());
      window.dispatchEvent(new CustomEvent('auth:expired', { detail: errorDetail }));
    }

    const err = new Error(errorDetail);
    err.status = response.status;
    throw err;
  }
  return response.json();
}

async function downloadBinaryFile(url, fallbackFilename) {
  const response = await safeFetch(url, {
    method: 'GET',
    headers: {
      ...getAuthHeader(),
    },
  });

  if (!response.ok) {
    let errorDetail = getStatusFallbackMessage(response.status);
    try {
      const errorData = await response.json();
      errorDetail = normalizeErrorDetail(errorData, response.status);
    } catch (_parseErr) {
      errorDetail = getStatusFallbackMessage(response.status);
    }

    if (response.status === 401 && window.location.pathname.startsWith('/admin')) {
      localStorage.removeItem(getTokenStorageKey());
      localStorage.removeItem(getUserStorageKey());
      window.dispatchEvent(new CustomEvent('auth:expired', { detail: errorDetail }));
    }

    const err = new Error(errorDetail);
    err.status = response.status;
    throw err;
  }

  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match && match[1] ? match[1] : fallbackFilename;

  const blobUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(blobUrl);

  return filename;
}

export const api = {
  // --- Autenticación y Recuperación ---
  async login(username, password) {
    const res = await safeFetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    return handleResponse(res);
  },

  async changePassword(newPassword, tempToken = null) {
    const authHeaders = tempToken
      ? { Authorization: `Bearer ${tempToken}` }
      : getAuthHeader();
    const res = await safeFetch(`${API_BASE}/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify({ new_password: newPassword }),
    });
    return handleResponse(res);
  },

  async recoverPassword(username, masterRecoveryPassword, newPassword) {
    const res = await safeFetch(`${API_BASE}/auth/recover`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username,
        master_recovery_password: masterRecoveryPassword,
        new_password: newPassword,
      }),
    });
    return handleResponse(res);
  },

  // --- Whitelabel / Configuración del Tenant ---
  async getConfig() {
    const res = await safeFetch(`${API_BASE}/config`);
    return handleResponse(res);
  },

  async updateConfig(configData) {
    const res = await safeFetch(`${API_BASE}/config`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
      body: JSON.stringify(configData),
    });
    return handleResponse(res);
  },

  // --- Horarios del Tenant ---
  async getSchedules() {
    const res = await safeFetch(`${API_BASE}/schedules`, {
      headers: { ...getAuthHeader() },
    });
    return handleResponse(res);
  },

  async createSchedule(scheduleData) {
    const res = await safeFetch(`${API_BASE}/schedules`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
      body: JSON.stringify(scheduleData),
    });
    return handleResponse(res);
  },

  async updateSchedule(scheduleId, scheduleData) {
    const res = await safeFetch(`${API_BASE}/schedules/${scheduleId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
      body: JSON.stringify(scheduleData),
    });
    return handleResponse(res);
  },

  async deleteSchedule(scheduleId) {
    const res = await safeFetch(`${API_BASE}/schedules/${scheduleId}`, {
      method: 'DELETE',
      headers: { ...getAuthHeader() },
    });
    return handleResponse(res);
  },

  // --- Gestión de Empleados y Licencias (Protegido con JWT) ---
  async getLicenseStatus() {
    const res = await safeFetch(`${API_BASE}/employees/license`, {
      headers: { ...getAuthHeader() },
    });
    return handleResponse(res);
  },


  async getEmployeePhoto(employeeId, signal) {
    const res = await safeFetch(
      `${API_BASE}/employees/${employeeId}/photo`,
      {
        headers: { ...getAuthHeader() },
        cache: 'no-store',
        signal,
      }
    );

    if (!res.ok) {
      throw new Error('Fotografia no disponible');
    }

    return res.blob();
  },

  async getEmployees(includeDismissed = true) {
    const res = await safeFetch(`${API_BASE}/employees?include_dismissed=${includeDismissed}`, {
      headers: {
        ...getAuthHeader(),
      },
    });
    return handleResponse(res);
  },

  async createEmployee(employeeData) {
    const res = await safeFetch(`${API_BASE}/employees`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
      body: JSON.stringify(employeeData),
    });
    return handleResponse(res);
  },

  async updateEmployee(employeeId, employeeData) {
    const res = await safeFetch(`${API_BASE}/employees/${employeeId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
      body: JSON.stringify(employeeData),
    });
    return handleResponse(res);
  },

  async dismissEmployee(employeeId, reason) {
    const res = await safeFetch(`${API_BASE}/employees/${employeeId}/dismiss`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
      body: JSON.stringify({ dismissal_reason: reason }),
    });
    return handleResponse(res);
  },

  async reactivateEmployee(employeeId) {
    const res = await safeFetch(`${API_BASE}/employees/${employeeId}/reactivate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
    });
    return handleResponse(res);
  },

  // --- Marcaje, Asistencia y Justificaciones ---
  async checkIn({
    frameFrontal,
    frameGiro,
    expectedDirection,
    latitude,
    longitude,
    status = 'IN',
    source = 'web_mobile',
  }) {
    const res = await safeFetch(`${API_BASE}/attendance/check-in`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        frame_frontal: frameFrontal,
        frame_giro: frameGiro,
        expected_direction: expectedDirection,
        latitude,
        longitude,
        status,
        source,
      }),
    });
    return handleResponse(res);
  },

  async getAttendanceLogs(limit = 150) {
    const res = await safeFetch(`${API_BASE}/attendance/logs?limit=${limit}`, {
      headers: {
        ...getAuthHeader(),
      },
    });
    return handleResponse(res);
  },

  async justifyAttendance(attendanceId, justificacionText) {
    const res = await safeFetch(`${API_BASE}/attendance/${attendanceId}/justify`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
      body: JSON.stringify({ justificacion_retraso: justificacionText }),
    });
    return handleResponse(res);
  },

  // --- Exportaciones Mensuales (PDF No Modificable AES-256 y Excel Editable) ---
  async getAvailableReportPeriods() {
    const res = await safeFetch(`${API_BASE}/reports/available-periods`, {
      headers: {
        ...getAuthHeader(),
      },
    });
    return handleResponse(res);
  },

  async exportMonthlyPdf(year, month) {
    const mm = String(month).padStart(2, '0');
    return downloadBinaryFile(
      `${API_BASE}/reports/export/pdf?year=${encodeURIComponent(year)}&month=${encodeURIComponent(month)}`,
      `reporte_asistencia_${year}_${mm}.pdf`
    );
  },

  async exportMonthlyExcel(year, month) {
    const mm = String(month).padStart(2, '0');
    return downloadBinaryFile(
      `${API_BASE}/reports/export/excel?year=${encodeURIComponent(year)}&month=${encodeURIComponent(month)}`,
      `reporte_asistencia_${year}_${mm}.xlsx`
    );
  },

  // --- Consola Global SuperAdmin (exclusivo desde admin.*) ---
  async getSuperAdminPlans() {
    const res = await safeFetch(`${API_BASE}/superadmin/plans`, {
      headers: { ...getAuthHeader() },
    });
    return handleResponse(res);
  },

  async getSuperAdminCompanies() {
    const res = await safeFetch(`${API_BASE}/superadmin/companies`, {
      headers: { ...getAuthHeader() },
    });
    return handleResponse(res);
  },

  async createSuperAdminCompany(companyData) {
    const res = await safeFetch(`${API_BASE}/superadmin/companies`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
      body: JSON.stringify(companyData),
    });
    return handleResponse(res);
  },

  async updateSuperAdminCompany(empresaId, companyData) {
    const res = await safeFetch(`${API_BASE}/superadmin/companies/${empresaId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
      body: JSON.stringify(companyData),
    });
    return handleResponse(res);
  },

  async updateSuperAdminSubscription(empresaId, subData) {
    const res = await safeFetch(`${API_BASE}/superadmin/companies/${empresaId}/subscription`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
      body: JSON.stringify(subData),
    });
    return handleResponse(res);
  },

  // --- Cuentas Admin Dinámicas por Tenant (SuperAdmin) ---
  async getTenantAdmins(empresaId) {
    const res = await safeFetch(`${API_BASE}/superadmin/tenants/${empresaId}/admins`, {
      headers: { ...getAuthHeader() },
    });
    return handleResponse(res);
  },

  async createTenantAdmin(empresaId, username) {
    const res = await safeFetch(`${API_BASE}/superadmin/tenants/${empresaId}/admins`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
      body: JSON.stringify({ username }),
    });
    return handleResponse(res);
  },

  async resetTenantAdminPassword(empresaId, adminId) {
    const res = await safeFetch(
      `${API_BASE}/superadmin/tenants/${empresaId}/admins/${adminId}/reset-password`,
      {
        method: 'POST',
        headers: { ...getAuthHeader() },
      }
    );
    return handleResponse(res);
  },

  async deleteTenantAdmin(empresaId, adminId) {
    const res = await safeFetch(
      `${API_BASE}/superadmin/tenants/${empresaId}/admins/${adminId}`,
      {
        method: 'DELETE',
        headers: { ...getAuthHeader() },
      }
    );
    return handleResponse(res);
  },
};
