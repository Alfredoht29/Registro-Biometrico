import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { History, RefreshCw, MapPin, Calendar, Clock, CheckCircle, ArrowDownLeft, ArrowUpRight } from 'lucide-react';

export default function AttendanceLogs({ tenantConfig }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  const primaryColor = tenantConfig?.primary_color || '#2563eb';

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const data = await api.getAttendanceLogs(100);
      setLogs(data);
    } catch (err) {
      console.error('Error cargando historial de asistencia:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Historial de Marcajes</h2>
          <p className="text-sm text-slate-500 mt-1">
            Registro cronológico de entradas y salidas biométricas validadas con geolocalización.
          </p>
        </div>
        <button
          onClick={fetchLogs}
          disabled={loading}
          className="inline-flex items-center space-x-2 px-4 py-2 border border-slate-200 rounded-xl text-slate-700 bg-white hover:bg-slate-50 text-sm font-semibold shadow-sm transition"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-600' : ''}`} />
          <span>Actualizar Registros</span>
        </button>
      </div>

      {/* Tabla de Registros */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center text-slate-400">
            <RefreshCw className="w-8 h-8 animate-spin mb-3 text-blue-500" />
            <p className="text-sm">Consultando registros locales...</p>
          </div>
        ) : logs.length === 0 ? (
          <div className="text-center py-16">
            <History className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-slate-700">Sin registros de asistencia</h3>
            <p className="text-xs text-slate-400 mt-1">
              Las marcas de entrada o salida realizadas en el Kiosko aparecerán aquí.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 font-semibold text-xs uppercase tracking-wider">
                <tr>
                  <th className="py-3.5 px-4">Fecha y Hora</th>
                  <th className="py-3.5 px-4">Empleado</th>
                  <th className="py-3.5 px-4">Tipo</th>
                  <th className="py-3.5 px-4">Dirección Resuelta (Texto Plano)</th>
                  <th className="py-3.5 px-4 text-center">Origen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((record) => {
                  const dateObj = new Date(record.timestamp);
                  const isIN = record.status === 'IN';
                  return (
                    <tr key={record.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap text-xs text-slate-600">
                        <div className="flex items-center space-x-1.5 font-medium text-slate-900">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          <span>{dateObj.toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City' })}</span>
                        </div>
                        <div className="flex items-center space-x-1.5 text-slate-400 text-[11px] mt-0.5">
                          <Clock className="w-3 h-3" />
                          <span>{dateObj.toLocaleTimeString('es-MX', { timeZone: 'America/Mexico_City' })}</span>
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-bold text-slate-900 text-sm">
                          {record.employee_name || 'Empleado'}
                        </div>
                        <div className="text-xs font-mono text-slate-400">
                          #{record.employee_code || record.employee_id}
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                            isIN ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {isIN ? <ArrowDownLeft className="w-3.5 h-3.5" /> : <ArrowUpRight className="w-3.5 h-3.5" />}
                          <span>{isIN ? 'Entrada (IN)' : 'Salida (OUT)'}</span>
                        </span>
                      </td>

                      <td className="py-3 px-4 text-xs text-slate-700 max-w-xs">
                        {record.maps_url || (record.latitude != null && record.longitude != null) ? (
                          <a
                            href={
                              record.maps_url ||
                              `https://www.google.com/maps?q=${record.latitude},${record.longitude}`
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-start space-x-1.5 text-slate-700 hover:text-blue-600 transition"
                          >
                            <MapPin className="w-4 h-4 text-blue-500 flex-shrink-0 mt-0.5" />
                            <span>
                              <span className="font-medium leading-relaxed underline decoration-slate-300">
                                {record.location_address}
                              </span>
                              {record.latitude != null && record.longitude != null && (
                                <span className="block text-[10px] font-mono text-blue-600 mt-0.5">
                                  {Number(record.latitude).toFixed(5)}, {Number(record.longitude).toFixed(5)}
                                </span>
                              )}
                            </span>
                          </a>
                        ) : (
                          <div className="flex items-start space-x-1.5">
                            <MapPin className="w-4 h-4 text-slate-400 flex-shrink-0 mt-0.5" />
                            <span className="font-medium leading-relaxed">{record.location_address}</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-center text-xs">
                        <span className="bg-slate-100 text-slate-600 px-2.5 py-0.5 rounded-full font-medium">
                          {record.source}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
