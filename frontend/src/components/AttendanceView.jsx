import React, { useState, useRef } from 'react';
import CameraCapture from './CameraCapture';
import { api } from '../services/api';
import { CheckCircle2, AlertTriangle, MapPin, User, Clock, ArrowRight, Sparkles } from 'lucide-react';

export default function AttendanceView({ tenantConfig }) {
  const cameraRef = useRef(null);
  const [statusType, setStatusType] = useState('IN'); // 'IN' o 'OUT'
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const primaryColor = tenantConfig?.primary_color || '#2563eb';

  // Obtener geolocalización del navegador
  const getCoordinates = () => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        console.warn('Geolocalización no soportada en este navegador');
        resolve({ latitude: null, longitude: null });
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          });
        },
        (geoError) => {
          console.warn('Aviso de geolocalización:', geoError.message);
          // Resuelve con null para que el backend aplique fallback on-premise
          resolve({ latitude: null, longitude: null });
        },
        { enableHighAccuracy: true, timeout: 5000, maximumAge: 10000 }
      );
    });
  };

  const handleCheckIn = async () => {
    setError(null);
    setResult(null);

    if (!cameraRef.current) return;

    try {
      setLoading(true);

      // 1. Capturar fotograma en Base64 JPEG
      const imageBase64 = cameraRef.current.capture();

      // 2. Obtener coordenadas GPS en paralelo
      const { latitude, longitude } = await getCoordinates();

      // 3. Enviar al endpoint de Check-In
      const response = await api.checkIn({
        imageBase64,
        latitude,
        longitude,
        status: statusType,
        source: 'web_mobile',
      });

      setResult(response);
    } catch (err) {
      console.error('Error registrando asistencia:', err);
      setError(err.message || 'No fue posible validar el registro de asistencia.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-6">
      {/* Encabezado Kiosko */}
      <div className="text-center mb-6">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
          Marcaje Facial de Asistencia
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Sitúate frente a la cámara dentro de la guía y presiona el botón para registrar tu asistencia.
        </p>
      </div>

      {/* Selector de Entrada / Salida */}
      <div className="flex justify-center mb-5">
        <div className="bg-slate-200/80 p-1 rounded-xl flex space-x-1 shadow-inner">
          <button
            onClick={() => setStatusType('IN')}
            className={`px-6 py-2 rounded-lg text-sm font-semibold transition-all ${
              statusType === 'IN'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Entrada (IN)
          </button>
          <button
            onClick={() => setStatusType('OUT')}
            className={`px-6 py-2 rounded-lg text-sm font-semibold transition-all ${
              statusType === 'OUT'
                ? 'bg-amber-600 text-white shadow'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Salida (OUT)
          </button>
        </div>
      </div>

      {/* Visor de Cámara con Guía */}
      <CameraCapture ref={cameraRef} showGuide={true} />

      {/* Botón Principal de Acción */}
      <div className="mt-6 flex justify-center">
        <button
          onClick={handleCheckIn}
          disabled={loading}
          className={`w-full max-w-md py-3.5 px-6 rounded-xl font-bold text-base text-white shadow-lg transition-all transform active:scale-95 flex items-center justify-center space-x-3 ${
            loading ? 'opacity-70 cursor-not-allowed' : 'hover:opacity-95'
          }`}
          style={{ backgroundColor: primaryColor }}
        >
          {loading ? (
            <>
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>Procesando Biometría y Ubicación...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-5 h-5" />
              <span>Registrar Asistencia ({statusType === 'IN' ? 'Entrada' : 'Salida'})</span>
            </>
          )}
        </button>
      </div>

      {/* Alerta de Error / Rostro No Coincide */}
      {error && (
        <div className="mt-6 max-w-md mx-auto p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start space-x-3 text-rose-800 shadow-sm animate-fade-in">
          <AlertTriangle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm">
            <h4 className="font-semibold text-rose-900">No se pudo verificar la asistencia</h4>
            <p className="mt-0.5 text-rose-700">{error}</p>
          </div>
        </div>
      )}

      {/* Modal / Tarjeta de Feedback Exitoso tras el Marcaje */}
      {result && (
        <div className="mt-6 max-w-md mx-auto bg-white border border-emerald-200 rounded-2xl p-5 shadow-xl animate-fade-in">
          <div className="flex items-center space-x-2 text-emerald-600 mb-4 pb-3 border-b border-emerald-100">
            <CheckCircle2 className="w-6 h-6 flex-shrink-0" />
            <h3 className="font-bold text-lg text-emerald-950">¡Asistencia Confirmada!</h3>
          </div>

          <div className="flex items-center space-x-4 mb-4">
            {result.face_image_url ? (
              <img
                src={result.face_image_url}
                alt={result.employee_name}
                className="w-16 h-16 rounded-full object-cover border-2 border-emerald-500 shadow"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xl">
                <User className="w-8 h-8" />
              </div>
            )}
            <div>
              <p className="text-xs text-slate-400 uppercase font-semibold">Empleado Reconocido</p>
              <h4 className="text-lg font-bold text-slate-900">{result.employee_name}</h4>
              <p className="text-xs text-slate-500 font-mono">ID: {result.employee_code}</p>
            </div>
          </div>

          <div className="space-y-2 text-xs text-slate-600 bg-slate-50 p-3.5 rounded-xl border border-slate-100">
            <div className="flex items-start space-x-2">
              <MapPin className="w-4 h-4 text-slate-500 flex-shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-slate-800">Ubicación Resuelta:</span>
                <p className="text-slate-600 mt-0.5 font-medium">{result.location_address}</p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center space-x-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  {new Date(result.timestamp).toLocaleTimeString('es-ES', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </div>
              <span
                className={`px-2 py-0.5 rounded font-bold uppercase tracking-wider text-[10px] ${
                  result.status === 'IN' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                }`}
              >
                {result.status === 'IN' ? 'Entrada' : 'Salida'}
              </span>
            </div>

            {result.similarity_score !== undefined && (
              <div className="text-[11px] text-slate-400 pt-1 text-right">
                Similitud Biométrica: <span className="font-mono text-slate-700 font-semibold">{(result.similarity_score * 100).toFixed(1)}%</span>
              </div>
            )}
          </div>

          <button
            onClick={() => setResult(null)}
            className="w-full mt-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-all"
          >
            Listo para siguiente marcaje
          </button>
        </div>
      )}
    </div>
  );
}
