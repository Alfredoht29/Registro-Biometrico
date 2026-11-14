/**
 * Capa de Servicios API para el Frontend (Kiosko + Panel Admin)
 */

const API_BASE = '/api';

function getAuthHeader() {
  const token = localStorage.getItem('admin_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function handleResponse(response) {
  if (!response.ok) {
    let errorDetail = 'Error en la petición al servidor';
    try {
      const errorData = await response.json();
      errorDetail = errorData.detail || errorData.message || errorDetail;
    } catch (e) {
      errorDetail = response.statusText || errorDetail;
    }
    
    // Si la sesión expiró en el panel admin, limpiar token
    if (response.status === 401 && window.location.pathname.startsWith('/admin')) {
      localStorage.removeItem('admin_token');
      localStorage.removeItem('admin_user');
    }

    throw new Error(errorDetail);
  }
  return response.json();
}

export const api = {
  // --- Autenticación y Recuperación ---
  async login(username, password) {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    return handleResponse(res);
  },

  async recoverPassword(username, masterRecoveryPassword, newPassword) {
    const res = await fetch(`${API_BASE}/auth/recover`, {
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
    const res = await fetch(`${API_BASE}/config`);
    return handleResponse(res);
  },

  async updateConfig(configData) {
    const res = await fetch(`${API_BASE}/config`, {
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
    const res = await fetch(`${API_BASE}/employees?include_dismissed=${includeDismissed}`, {
      headers: {
        ...getAuthHeader(),
      },
    });
    return handleResponse(res);
  },

  async createEmployee(employeeData) {
    const res = await fetch(`${API_BASE}/employees`, {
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
    const res = await fetch(`${API_BASE}/employees/${employeeId}/dismiss`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
      body: JSON.stringify({ dismissal_reason: reason }),
    });
    return handleResponse(res);
  },

  // --- Marcaje y Asistencia ---
  async checkIn({ imageBase64, latitude, longitude, status = 'IN', source = 'web_mobile' }) {
    const res = await fetch(`${API_BASE}/attendance/check-in`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image_base64: imageBase64,
        latitude,
        longitude,
        status,
        source,
      }),
    });
    return handleResponse(res);
  },

  async getAttendanceLogs(limit = 100) {
    const res = await fetch(`${API_BASE}/attendance/logs?limit=${limit}`, {
      headers: {
        ...getAuthHeader(),
      },
    });
    return handleResponse(res);
  },
};
