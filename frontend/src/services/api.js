/**
 * Capa de Servicios API para el Frontend (Kiosko + Panel Admin)
 * Incluye normalización estricta de errores para mostrar siempre mensajes claros en español.
 */

const API_BASE = '/api';

const FIELD_NAMES_ES = {
  frame_frontal: 'fotografía frontal',
  frame_giro: 'fotografía de giro (prueba de vida)',
  expected_direction: 'dirección de prueba de vida',
  image_base64: 'fotografía del rostro',
  employee_code: 'código de empleado',
  first_name: 'nombres',
  last_name: 'apellidos',
  dismissal_reason: 'motivo de la baja',
  username: 'usuario',
  password: 'contraseña',
  new_password: 'nueva contraseña',
  master_recovery_password: 'contraseña maestra de recuperación',
  company_name: 'nombre de la empresa',
  logo_url: 'URL del logotipo',
  year: 'año',
  month: 'mes',
};

function getAuthHeader() {
  const token = localStorage.getItem('admin_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function getStatusFallbackMessage(status) {
  switch (status) {
    case 400:
      return 'No se pudo procesar la solicitud. Revisa los datos capturados e intenta de nuevo.';
    case 401:
      return 'Tu sesión administrativa ha expirado o las credenciales son incorrectas.';
    case 403:
      return 'No tienes permisos para realizar esta acción.';
    case 404:
      return 'No se encontró coincidencia con ningún colaborador activo.';
    case 413:
      return 'La fotografía es demasiado pesada. Intenta con una imagen más ligera.';
    case 422:
      return 'Algunos campos requeridos están incompletos o tienen un formato no válido.';
    case 500:
    case 502:
    case 503:
    case 504:
      return 'El servidor local está ocupado o en mantenimiento temporal. Intenta en unos segundos.';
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
      'No se pudo conectar con el servidor biométrico local. Verifica tu conexión de red e intenta nuevamente.'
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
      localStorage.removeItem('admin_token');
      localStorage.removeItem('admin_user');
      window.dispatchEvent(new CustomEvent('auth:expired', { detail: errorDetail }));
    }

    throw new Error(errorDetail);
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
      localStorage.removeItem('admin_token');
      localStorage.removeItem('admin_user');
      window.dispatchEvent(new CustomEvent('auth:expired', { detail: errorDetail }));
    }

    throw new Error(errorDetail);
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

  // --- Whitelabel / Configuración ---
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

  // --- Gestión de Empleados (Protegido con JWT) ---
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

  // --- Marcaje y Asistencia (con Prueba de Vida Activa en 2 Pasos) ---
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

  async getAttendanceLogs(limit = 100) {
    const res = await safeFetch(`${API_BASE}/attendance/logs?limit=${limit}`, {
      headers: {
        ...getAuthHeader(),
      },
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
};
