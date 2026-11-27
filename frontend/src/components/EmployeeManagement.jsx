import React, { useState, useEffect, useRef } from 'react';
import { api } from '../services/api';
import CameraCapture from './CameraCapture';
import {
  UserPlus,
  UserX,
  CheckCircle,
  XCircle,
  Camera,
  Upload,
  RefreshCw,
  Search,
  AlertTriangle,
  X,
  FileText
} from 'lucide-react';

export default function EmployeeManagement({ tenantConfig }) {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all', 'active', 'dismissed'

  // Modal Enrolamiento
  const [showEnrollModal, setShowEnrollModal] = useState(false);
  const [enrollForm, setEnrollForm] = useState({
    employee_code: '',
    first_name: '',
    last_name: '',
    image_base64: '',
  });
  const [enrollMode, setEnrollMode] = useState('camera'); // 'camera' o 'upload'
  const [enrollLoading, setEnrollLoading] = useState(false);
  const [enrollError, setEnrollError] = useState('');
  const enrollCameraRef = useRef(null);

  // Modal Baja
  const [showDismissModal, setShowDismissModal] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [dismissReason, setDismissReason] = useState('Término de contrato');
  const [dismissLoading, setDismissLoading] = useState(false);
  const [dismissError, setDismissError] = useState('');

  const primaryColor = tenantConfig?.primary_color || '#2563eb';

  const loadEmployees = async () => {
    try {
      setLoading(true);
      const data = await api.getEmployees(true);
      setEmployees(data);
    } catch (err) {
      console.error('Error cargando empleados:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEmployees();
  }, []);

  // Manejar captura de cámara para enrolamiento
  const handleSnapEnrollPhoto = () => {
    if (enrollCameraRef.current) {
      try {
        const photoBase64 = enrollCameraRef.current.capture();
        setEnrollForm((prev) => ({ ...prev, image_base64: photoBase64 }));
      } catch (err) {
        setEnrollError(err.message || 'Error capturando foto');
      }
    }
  };

  // Manejar subida de archivo para enrolamiento
  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setEnrollForm((prev) => ({ ...prev, image_base64: reader.result }));
      };
      reader.readAsDataURL(file);
    }
  };

  // Enviar formulario de enrolamiento
  const handleEnrollSubmit = async (e) => {
    e.preventDefault();
    setEnrollError('');

    if (!enrollForm.employee_code.trim()) {
      setEnrollError('El código de empleado es requerido.');
      return;
    }
    if (!enrollForm.first_name.trim() || !enrollForm.last_name.trim()) {
      setEnrollError('Nombre y apellidos son requeridos.');
      return;
    }
    if (!enrollForm.image_base64) {
      setEnrollError('Debe capturar o subir una fotografía del rostro.');
      return;
    }

    try {
      setEnrollLoading(true);
      await api.createEmployee(enrollForm);
      setShowEnrollModal(false);
      setEnrollForm({ employee_code: '', first_name: '', last_name: '', image_base64: '' });
      await loadEmployees();
    } catch (err) {
      setEnrollError(err.message || 'Error al enrolar empleado');
    } finally {
      setEnrollLoading(false);
    }
  };

  // Procesar Baja
  const handleDismissSubmit = async (e) => {
    e.preventDefault();
    if (!selectedEmployee) return;

    try {
      setDismissLoading(true);
      setDismissError('');
      await api.dismissEmployee(selectedEmployee.id, dismissReason);
      setShowDismissModal(false);
      setSelectedEmployee(null);
      setDismissReason('Término de contrato');
      await loadEmployees();
    } catch (err) {
      setDismissError(err.message || 'Error al procesar la baja');
    } finally {
      setDismissLoading(false);
    }
  };

  // Filtrado de empleados
  const filteredEmployees = employees.filter((emp) => {
    const matchesSearch =
      emp.employee_code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      `${emp.first_name} ${emp.last_name}`.toLowerCase().includes(searchTerm.toLowerCase());

    if (statusFilter === 'active') return matchesSearch && emp.is_active;
    if (statusFilter === 'dismissed') return matchesSearch && !emp.is_active;
    return matchesSearch;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Barra Superior */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Gestión de Empleados</h2>
          <p className="text-sm text-slate-500 mt-1">
            Enrola nuevos trabajadores, administra expedientes biométricos y registra bajas.
          </p>
        </div>
        <button
          onClick={() => {
            setEnrollError('');
            setEnrollForm({ employee_code: '', first_name: '', last_name: '', image_base64: '' });
            setShowEnrollModal(true);
          }}
          className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl text-white font-semibold text-sm shadow hover:opacity-95 transition-all"
          style={{ backgroundColor: primaryColor }}
        >
          <UserPlus className="w-4 h-4" />
          <span>Enrolar Nuevo Empleado</span>
        </button>
      </div>

      {/* Filtros y Búsqueda */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 mb-6 flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por nombre o código..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex items-center space-x-2 w-full sm:w-auto">
          <span className="text-xs text-slate-500 font-medium">Estado:</span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">Todos ({employees.length})</option>
            <option value="active">Activos ({employees.filter((e) => e.is_active).length})</option>
            <option value="dismissed">Bajas ({employees.filter((e) => !e.is_active).length})</option>
          </select>
          <button
            onClick={loadEmployees}
            title="Refrescar lista"
            className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Lista / Grid de Empleados */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center text-slate-400">
          <RefreshCw className="w-8 h-8 animate-spin mb-3 text-blue-500" />
          <p className="text-sm">Cargando base de empleados...</p>
        </div>
      ) : filteredEmployees.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-slate-300">
          <UserPlus className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-700">No se encontraron empleados</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
            {searchTerm ? 'No hay coincidencias con tu búsqueda.' : 'Aún no se ha enrolado ningún empleado en el sistema.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredEmployees.map((emp) => (
            <div
              key={emp.id}
              className={`bg-white rounded-2xl border p-5 shadow-sm transition-all hover:shadow-md flex flex-col justify-between ${
                emp.is_active ? 'border-slate-200' : 'border-rose-200 bg-rose-50/20'
              }`}
            >
              <div>
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center space-x-3">
                    <img
                      src={`/storage/${emp.face_image_path}`}
                      alt={emp.full_name || emp.first_name}
                      className="w-14 h-14 rounded-full object-cover border-2 border-slate-200 shadow-sm"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src =
                          "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 120' fill='none'><rect width='120' height='120' fill='%23f1f5f9'/><circle cx='60' cy='48' r='16' stroke='%23475569' stroke-width='5'/><path d='M32 92C32 78 44 68 60 68C76 68 88 78 88 92' stroke='%23475569' stroke-width='5' stroke-linecap='round'/></svg>";
                      }}
                    />
                    <div>
                      <h3 className="font-bold text-slate-900 text-base leading-snug">
                        {emp.full_name || `${emp.first_name} ${emp.last_name}`}
                      </h3>
                      <span className="text-xs font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                        #{emp.employee_code}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                      emp.is_active
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {emp.is_active ? (
                      <>
                        <CheckCircle className="w-3.5 h-3.5" />
                        <span>Activo</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Baja</span>
                      </>
                    )}
                  </span>
                </div>

                <div className="text-xs text-slate-500 space-y-1.5 pt-2 border-t border-slate-100">
                  <div className="flex justify-between">
                    <span>Enrolado:</span>
                    <span className="font-medium text-slate-700">
                      {new Date(emp.created_at).toLocaleDateString('es-ES')}
                    </span>
                  </div>

                  {!emp.is_active && (
                    <div className="bg-rose-50 p-2.5 rounded-lg border border-rose-100 mt-2 text-rose-900">
                      <div className="flex items-center space-x-1 font-semibold text-rose-700 mb-0.5">
                        <FileText className="w-3.5 h-3.5" />
                        <span>Motivo de baja:</span>
                      </div>
                      <p className="text-xs">{emp.dismissal_reason || 'No especificado'}</p>
                      {emp.dismissed_at && (
                        <p className="text-[10px] text-rose-500 mt-1">
                          Fecha: {new Date(emp.dismissed_at).toLocaleString('es-ES')}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Acciones */}
              {emp.is_active && (
                <div className="mt-5 pt-3 border-t border-slate-100 flex justify-end">
                  <button
                    onClick={() => {
                      setSelectedEmployee(emp);
                      setDismissError('');
                      setDismissReason('Término de contrato');
                      setShowDismissModal(true);
                    }}
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 transition"
                  >
                    <UserX className="w-3.5 h-3.5" />
                    <span>Dar de Baja</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* MODAL ENROLAR EMPLEADO */}
      {showEnrollModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <UserPlus className="w-5 h-5 text-blue-600" />
                <h3 className="text-lg font-bold text-slate-900">Enrolar Nuevo Empleado</h3>
              </div>
              <button
                onClick={() => setShowEnrollModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {enrollError && (
              <div className="mt-4 p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center space-x-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                <span>{enrollError}</span>
              </div>
            )}

            <form onSubmit={handleEnrollSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Código de Empleado / Nómina *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. EMP-1001"
                  value={enrollForm.employee_code}
                  onChange={(e) => setEnrollForm({ ...enrollForm, employee_code: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Nombres *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Carlos"
                    value={enrollForm.first_name}
                    onChange={(e) => setEnrollForm({ ...enrollForm, first_name: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Apellidos *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Martínez"
                    value={enrollForm.last_name}
                    onChange={(e) => setEnrollForm({ ...enrollForm, last_name: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Selección de Método de Captura */}
              <div className="pt-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Fotografía de Referencia Facial *
                </label>

                <div className="flex space-x-2 mb-3">
                  <button
                    type="button"
                    onClick={() => setEnrollMode('camera')}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center space-x-1.5 border ${
                      enrollMode === 'camera'
                        ? 'bg-blue-50 border-blue-600 text-blue-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Cámara en Vivo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnrollMode('upload')}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center space-x-1.5 border ${
                      enrollMode === 'upload'
                        ? 'bg-blue-50 border-blue-600 text-blue-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Subir Archivo</span>
                  </button>
                </div>

                {enrollMode === 'camera' ? (
                  <div className="space-y-3">
                    <CameraCapture ref={enrollCameraRef} showGuide={true} />
                    <button
                      type="button"
                      onClick={handleSnapEnrollPhoto}
                      className="w-full py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold flex items-center justify-center space-x-2 transition"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Tomar Foto de Referencia</span>
                    </button>
                  </div>
                ) : (
                  <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center">
                    <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                    <label className="cursor-pointer text-xs font-semibold text-blue-600 hover:text-blue-700">
                      <span>Seleccionar imagen JPG / PNG</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                    <p className="text-[10px] text-slate-400 mt-1">
                      Foto clara y frontal del rostro
                    </p>
                  </div>
                )}

                {/* Previsualización de la foto seleccionada */}
                {enrollForm.image_base64 && (
                  <div className="mt-3 flex items-center space-x-3 p-2 bg-slate-50 border border-slate-200 rounded-xl">
                    <img
                      src={enrollForm.image_base64}
                      alt="Preview"
                      className="w-14 h-14 rounded-lg object-cover border border-slate-300"
                    />
                    <div className="text-xs">
                      <p className="font-semibold text-slate-700">Fotografía cargada lista</p>
                      <p className="text-slate-400 text-[11px]">Se procesará el vector facial de 128 floats</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-4 flex justify-end space-x-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowEnrollModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={enrollLoading}
                  className="px-5 py-2 rounded-lg text-xs font-bold text-white shadow hover:opacity-95 transition flex items-center space-x-1.5"
                  style={{ backgroundColor: primaryColor }}
                >
                  {enrollLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{enrollLoading ? 'Enrolando...' : 'Guardar y Enrolar'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DAR DE BAJA */}
      {showDismissModal && selectedEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2 text-rose-600">
                <UserX className="w-5 h-5" />
                <h3 className="text-lg font-bold text-slate-900">Baja de Empleado</h3>
              </div>
              <button
                onClick={() => setShowDismissModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {dismissError && (
              <div className="mt-4 p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center space-x-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                <span>{dismissError}</span>
              </div>
            )}

            <form onSubmit={handleDismissSubmit} className="mt-4 space-y-4">
              <p className="text-sm text-slate-600">
                ¿Estás seguro de dar de baja a{' '}
                <strong className="text-slate-900 font-bold">
                  {selectedEmployee.full_name || selectedEmployee.first_name}
                </strong>{' '}
                (#{selectedEmployee.employee_code})?
              </p>
              <p className="text-xs text-slate-500">
                El empleado ya no podrá registrar asistencia facial en el Kiosko ni en la terminal MinMoe.
              </p>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Motivo de la Baja *
                </label>
                <select
                  value={dismissReason}
                  onChange={(e) => setDismissReason(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none mb-2"
                >
                  <option value="Término de contrato">Término de contrato</option>
                  <option value="Renuncia voluntaria">Renuncia voluntaria</option>
                  <option value="Despido justificado">Despido justificado</option>
                  <option value="Baja administrativa">Baja administrativa</option>
                  <option value="Otro">Otro motivo...</option>
                </select>

                {dismissReason === 'Otro' && (
                  <input
                    type="text"
                    required
                    placeholder="Especifique el motivo..."
                    onChange={(e) => setDismissReason(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  />
                )}
              </div>

              <div className="pt-4 flex justify-end space-x-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowDismissModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={dismissLoading}
                  className="px-5 py-2 rounded-lg text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 shadow transition flex items-center space-x-1.5"
                >
                  {dismissLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{dismissLoading ? 'Procesando...' : 'Confirmar Baja'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
