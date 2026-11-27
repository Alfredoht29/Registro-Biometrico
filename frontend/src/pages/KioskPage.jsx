import React, { useState, useEffect, useRef } from 'react';
import {
  Camera,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  LogIn,
  LogOut,
  MapPin,
  ArrowLeft,
  ArrowRight,
  ShieldCheck
} from 'lucide-react';
import CameraCapture from '../components/CameraCapture';
import DefaultLogo from '../components/DefaultLogo';
import { api } from '../services/api';

export default function KioskPage() {
  const [tenantConfig, setTenantConfig] = useState({
    company_name: 'Control de Asistencia Biométrico',
    logo_url: '',
    primary_color: '#2563eb',
  });
  const [logoError, setLogoError] = useState(false);
  const [statusType, setStatusType] = useState('IN'); // 'IN' o 'OUT'
  const [gpsLocation, setGpsLocation] = useState(null);
  const [gpsError, setGpsError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [successResult, setSuccessResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [isCameraActive, setIsCameraActive] = useState(true);

  // Estados de Prueba de Vida Activa en 2 Pasos (Anti-Spoofing)
  const [livenessStep, setLivenessStep] = useState('idle'); // 'idle' | 'turn_prompt' | 'verifying'
  const [expectedDirection, setExpectedDirection] = useState(null); // 'izquierda' | 'derecha'
  const cameraRef = useRef(null);
  const frontalFrameRef = useRef(null);
  const directionRef = useRef(null);
  const livenessTimerRef = useRef(null);

  // Cargar configuración de Tenant Whitelabel (público)
  useEffect(() => {
    async function loadConfig() {
      try {
        const config = await api.getConfig();
        if (config) {
          setTenantConfig(config);
          setLogoError(false);
        }
      } catch (err) {
        console.warn('Usando configuración por defecto en kiosko:', err);
      }
    }
    loadConfig();
  }, []);

  useEffect(() => {
    setLogoError(false);
  }, [tenantConfig.logo_url]);

  // Limpiar timers al desmontar
  useEffect(() => {
    return () => {
      if (livenessTimerRef.current) {
        clearTimeout(livenessTimerRef.current);
      }
    };
  }, []);

  // Capturar coordenadas GPS del navegador automáticamente
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setGpsLocation({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          });
          setGpsError(null);
        },
        (err) => {
          console.warn('GPS no disponible:', err.message);
          setGpsError('GPS local no disponible (se registrará ubicación base del servidor)');
        },
        { enableHighAccuracy: true, timeout: 6000 }
      );
    }
  }, []);

  // Paso 1: Captura frontal e inicio de instrucción aleatoria de giro
  const handleStartLivenessScan = (frontalBase64) => {
    if (loading || livenessStep === 'turn_prompt') return;

    setErrorMessage(null);
    setSuccessResult(null);

    frontalFrameRef.current = frontalBase64;
    const randomDirection = Math.random() < 0.5 ? 'izquierda' : 'derecha';
    directionRef.current = randomDirection;
    setExpectedDirection(randomDirection);
    setLivenessStep('turn_prompt');

    if (livenessTimerRef.current) {
      clearTimeout(livenessTimerRef.current);
    }

    // Paso 2 automático tras ~1.2 segundos para dar tiempo natural al giro de cabeza
    livenessTimerRef.current = setTimeout(() => {
      handleCompleteLivenessTurn();
    }, 1250);
  };

  // Paso 2: Captura del frame con giro y envío de ambos frames al backend
  const handleCompleteLivenessTurn = async () => {
    if (livenessTimerRef.current) {
      clearTimeout(livenessTimerRef.current);
      livenessTimerRef.current = null;
    }

    const frameFrontal = frontalFrameRef.current;
    const direction = directionRef.current;
    const frameGiro = cameraRef.current ? cameraRef.current.capture() : null;

    if (!frameFrontal || !frameGiro || !direction) {
      setLivenessStep('idle');
      setErrorMessage('No se pudo capturar la secuencia de prueba de vida. Intenta de nuevo.');
      return;
    }

    setLivenessStep('verifying');
    setLoading(true);
    setErrorMessage(null);

    try {
      const response = await api.checkIn({
        frameFrontal,
        frameGiro,
        expectedDirection: direction,
        latitude: gpsLocation ? gpsLocation.latitude : null,
        longitude: gpsLocation ? gpsLocation.longitude : null,
        status: statusType,
        source: 'web_mobile',
      });

      setSuccessResult(response);
      setIsCameraActive(false);
      setLivenessStep('idle');

      // Auto-reset después de 7 segundos para el siguiente colaborador
      setTimeout(() => {
        handleReset();
      }, 7000);
    } catch (err) {
      setErrorMessage(err.message || 'Error al procesar el reconocimiento facial y prueba de vida.');
      setLivenessStep('idle');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    if (livenessTimerRef.current) {
      clearTimeout(livenessTimerRef.current);
      livenessTimerRef.current = null;
    }
    setSuccessResult(null);
    setErrorMessage(null);
    setLivenessStep('idle');
    setExpectedDirection(null);
    setIsCameraActive(true);
  };

  const livenessOverlay =
    livenessStep === 'turn_prompt' && expectedDirection ? (
      <div className="w-full bg-amber-500/95 text-slate-950 font-extrabold px-4 py-3 rounded-xl shadow-2xl border-2 border-white flex items-center justify-center gap-2.5 animate-pulse text-xs sm:text-sm">
        {expectedDirection === 'izquierda' ? (
          <ArrowLeft className="w-5 h-5 shrink-0 stroke-[3]" />
        ) : (
          <ArrowRight className="w-5 h-5 shrink-0 stroke-[3]" />
        )}
        <span>
          Gira levemente la cabeza a la {expectedDirection}
        </span>
      </div>
    ) : null;

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col justify-between p-4 sm:p-6 font-sans select-none">
      {/* 1. Encabezado Limpio con Logo Protagonista (h-28 a h-32) - SIN NAVBAR */}
      <header className="flex flex-col items-center justify-center pt-2 sm:pt-4">
        {tenantConfig.logo_url && !logoError ? (
          <img
            src={tenantConfig.logo_url}
            alt={tenantConfig.company_name}
            className="h-28 sm:h-32 object-contain drop-shadow-md mb-2 transition-all duration-300"
            onError={() => setLogoError(true)}
          />
        ) : (
          <div className="mb-2 flex items-center justify-center">
            <DefaultLogo className="h-28 w-28 sm:h-32 sm:w-32 text-slate-100" />
          </div>
        )}
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white text-center">
          {tenantConfig.company_name}
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 font-medium flex items-center gap-1.5 mt-0.5">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Kiosko Biométrico con Prueba de Vida 3D</span>
        </p>
      </header>

      {/* 2. Área Central: Visor de Cámara y Controles de Marcaje */}
      <main className="w-full max-w-md mx-auto my-auto flex flex-col items-center">
        {/* Selector de Entrada / Salida */}
        <div className="w-full grid grid-cols-2 gap-3 mb-4">
          <button
            type="button"
            disabled={loading || livenessStep === 'turn_prompt'}
            onClick={() => setStatusType('IN')}
            className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-bold transition-all shadow-md active:scale-95 text-sm sm:text-base ${
              statusType === 'IN'
                ? 'bg-emerald-600 text-white ring-2 ring-emerald-400 shadow-emerald-900/50'
                : 'bg-slate-800 text-slate-400 hover:bg-slate-700 border border-slate-700'
            }`}
          >
            <LogIn className="w-5 h-5" />
            <span>Registrar Entrada</span>
          </button>

          <button
            type="button"
            disabled={loading || livenessStep === 'turn_prompt'}
            onClick={() => setStatusType('OUT')}
            className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-bold transition-all shadow-md active:scale-95 text-sm sm:text-base ${
              statusType === 'OUT'
                ? 'bg-amber-600 text-white ring-2 ring-amber-400 shadow-amber-900/50'
                : 'bg-slate-800 text-slate-400 hover:bg-slate-700 border border-slate-700'
            }`}
          >
            <LogOut className="w-5 h-5" />
            <span>Registrar Salida</span>
          </button>
        </div>

        {/* Pantalla de Confirmación de Marcaje Exitoso */}
        {successResult ? (
          <div className="w-full bg-slate-800/90 border border-emerald-500/40 rounded-2xl p-6 text-center shadow-2xl backdrop-blur-sm animate-fade-in">
            <div className="inline-flex p-3 bg-emerald-500/20 text-emerald-400 rounded-full mb-3">
              <CheckCircle2 className="w-12 h-12" />
            </div>

            <h2 className="text-xl sm:text-2xl font-bold text-white mb-1">
              ¡Marcaje Exitoso!
            </h2>
            <p className="text-sm font-semibold text-emerald-400 uppercase tracking-wide mb-4">
              {successResult.status === 'IN' ? 'Entrada Registrada' : 'Salida Registrada'}
            </p>

            <div className="bg-slate-900/80 rounded-xl p-4 text-left border border-slate-700 space-y-2 mb-5">
              <div>
                <span className="text-xs text-slate-400 block">Colaborador:</span>
                <span className="text-base font-bold text-white">
                  {successResult.employee_name}
                </span>
                <span className="text-xs text-slate-400 ml-2 font-mono">
                  (Código: {successResult.employee_code})
                </span>
              </div>

              <div>
                <span className="text-xs text-slate-400 block">Hora y Fecha:</span>
                <span className="text-sm text-slate-200">
                  {new Date(successResult.timestamp).toLocaleString()}
                </span>
              </div>

              <div>
                <span className="text-xs text-slate-400 block">Ubicación Registrada:</span>
                <span className="text-xs text-slate-300 flex items-start gap-1 mt-0.5">
                  <MapPin className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                  <span>{successResult.location_address}</span>
                </span>
              </div>
            </div>

            <button
              onClick={handleReset}
              className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl transition flex items-center justify-center gap-2 shadow-lg"
            >
              <RefreshCw className="w-4 h-4" />
              Siguiente Marcaje
            </button>
          </div>
        ) : (
          /* Visor de Cámara y Flujo de Prueba de Vida en 2 Pasos */
          <div className="w-full bg-slate-800/80 border border-slate-700 rounded-2xl p-4 shadow-xl flex flex-col items-center">
            {isCameraActive && (
              <div className="w-full">
                <CameraCapture
                  ref={cameraRef}
                  onCapture={handleStartLivenessScan}
                  isLoading={loading || livenessStep === 'turn_prompt'}
                  showCaptureButton={livenessStep !== 'turn_prompt'}
                  captureButtonText="Iniciar Escaneo con Prueba de Vida"
                  captureButtonLoadingText="Verificando Identidad y Prueba de Vida..."
                  overlayContent={livenessOverlay}
                />

                {/* Botón de confirmación durante el Paso 2 */}
                {livenessStep === 'turn_prompt' && expectedDirection && (
                  <button
                    type="button"
                    onClick={handleCompleteLivenessTurn}
                    className="mt-4 w-full py-3.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold rounded-xl transition shadow-lg flex items-center justify-center gap-2 text-sm sm:text-base"
                  >
                    {expectedDirection === 'izquierda' ? (
                      <ArrowLeft className="w-5 h-5" />
                    ) : (
                      <ArrowRight className="w-5 h-5" />
                    )}
                    <span>
                      Capturando giro a la {expectedDirection}... (Pulsa para confirmar ya)
                    </span>
                  </button>
                )}
              </div>
            )}

            {/* Mensajes de Alerta / Error */}
            {errorMessage && (
              <div className="w-full mt-4 p-3 bg-rose-500/20 border border-rose-500/40 text-rose-300 rounded-xl flex items-start gap-2 text-xs sm:text-sm">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-400" />
                <div className="flex-1">
                  <p className="font-semibold">Verificación rechazada</p>
                  <p className="opacity-90">{errorMessage}</p>
                </div>
              </div>
            )}

            {/* Indicador de GPS y Estado Anti-Spoofing */}
            <div className="w-full mt-3 flex items-center justify-between text-xs text-slate-400 px-1">
              <span className="flex items-center gap-1">
                <MapPin className={`w-3.5 h-3.5 ${gpsLocation ? 'text-emerald-400' : 'text-amber-400'}`} />
                {gpsLocation ? 'GPS Calibrado' : 'Ubicación On-Premise'}
              </span>
              <span className="text-emerald-400/90 font-medium">
                {livenessStep === 'turn_prompt'
                  ? 'Paso 2/2: Giro 3D...'
                  : 'Paso 1/2: Rostro Frontal'}
              </span>
            </div>
          </div>
        )}
      </main>

      {/* 3. Pie de Página Discreto con Enlace a Acceso Administrativo */}
      <footer className="text-center pt-4 pb-2 text-xs text-slate-500">
        <p className="mb-1">
          Terminal On-Premise 100% Local &bull; Anti-Spoofing YuNet + SFace
        </p>
        <a
          href="/admin"
          className="text-slate-400 hover:text-blue-400 font-medium underline underline-offset-4 transition"
        >
          Acceso Administrativo
        </a>
      </footer>
    </div>
  );
}
