import React, { useState, useEffect, useRef } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  LogIn,
  LogOut,
  MapPin,
  ShieldCheck,
  ScanFace
} from 'lucide-react';
import CameraCapture from '../components/CameraCapture';
import DefaultLogo from '../components/DefaultLogo';
import { api } from '../services/api';

function LivenessDirectionSvg({ direction }) {
  const isLeft = direction === 'izquierda';
  return (
    <div className="relative flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-400 shrink-0 shadow-inner">
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className={`w-10 h-10 sm:w-11 sm:h-11 ${isLeft ? 'animate-nudge-left' : 'animate-nudge-right'}`}
      >
        {/* Contorno estilizado de rostro */}
        <ellipse
          cx="32"
          cy="30"
          rx="12"
          ry="15"
          stroke="currentColor"
          strokeWidth="2.5"
          className="opacity-80"
        />
        {/* Rasgos desplazados indicando rotación 3D */}
        <circle cx={isLeft ? '26.5' : '33.5'} cy="28" r="1.6" fill="currentColor" />
        <circle cx={isLeft ? '33.5' : '40.5'} cy="28" r="1.6" fill="currentColor" />
        <path
          d={isLeft ? 'M29 31.5L27.5 34.5H30.5' : 'M35 31.5L36.5 34.5H33.5'}
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Arco + Flecha direccional prominente */}
        {isLeft ? (
          <>
            <path
              d="M49 50C40 55 24 55 13 48"
              stroke="#34d399"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d="M18 44L11.5 47.5L15.5 54"
              stroke="#34d399"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        ) : (
          <>
            <path
              d="M15 50C24 55 40 55 51 48"
              stroke="#34d399"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d="M46 44L52.5 47.5L48.5 54"
              stroke="#34d399"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
      </svg>
    </div>
  );
}

export default function KioskPage() {
  const [tenantConfig, setTenantConfig] = useState({
    company_name: 'Control de Asistencia Biométrico',
    logo_url: '',
    primary_color: '#2563eb',
  });
  const [logoError, setLogoError] = useState(false);
  const [statusType, setStatusType] = useState('IN'); // 'IN' o 'OUT'
  const [gpsLocation, setGpsLocation] = useState(null);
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
        },
        (err) => {
          console.warn('GPS no disponible:', err.message);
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

    // Paso 2 automático tras 1.5s para permitir el giro natural de cabeza
    livenessTimerRef.current = setTimeout(() => {
      handleCompleteLivenessTurn();
    }, 1500);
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

  // HUD compacto superior dentro del visor (nunca cubre el rostro del usuario)
  const topStepHud = (
    <div className="inline-flex items-center gap-2.5 backdrop-blur-md bg-slate-900/80 border border-slate-700/80 rounded-2xl px-3 py-1.5 shadow-lg transition-all duration-300 max-w-full">
      <span
        className={`w-2 h-2 rounded-full shrink-0 ${
          livenessStep === 'turn_prompt'
            ? 'bg-emerald-400 animate-ping'
            : livenessStep === 'verifying'
            ? 'bg-blue-400 animate-pulse'
            : 'bg-emerald-400'
        }`}
      />
      <div className="min-w-0">
        <span className="text-[11px] sm:text-xs font-semibold text-slate-100 block truncate">
          {livenessStep === 'turn_prompt' && expectedDirection
            ? `Paso 2 de 2: Gira levemente a la ${expectedDirection}`
            : livenessStep === 'verifying'
            ? 'Validando biometría facial 3D...'
            : 'Paso 1 de 2: Mira al frente'}
        </span>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col justify-between p-4 sm:p-6 font-sans select-none">
      {/* 1. Encabezado Limpio con Logo Protagonista */}
      <header className="flex flex-col items-center justify-center pt-1 sm:pt-3">
        {tenantConfig.logo_url && !logoError ? (
          <img
            src={tenantConfig.logo_url}
            alt={tenantConfig.company_name}
            className="h-24 sm:h-28 object-contain drop-shadow-md mb-2 transition-all duration-300"
            onError={() => setLogoError(true)}
          />
        ) : (
          <div className="mb-2 flex items-center justify-center">
            <DefaultLogo className="h-24 w-24 sm:h-28 sm:w-28 text-slate-100" />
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

      {/* 2. Área Central: Visor de Cámara y Modal de Prueba de Vida */}
      <main className="w-full max-w-md mx-auto my-auto flex flex-col items-center py-3">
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
          <div className="w-full bg-slate-800/90 border border-emerald-500/40 rounded-2xl p-6 text-center shadow-2xl backdrop-blur-md animate-fade-in">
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
                  <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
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
          /* Visor de Cámara y Modal Glassmorphism de Prueba de Vida en 2 Pasos */
          <div className="w-full bg-slate-800/75 backdrop-blur-md border border-slate-700/80 rounded-2xl p-3.5 sm:p-4 shadow-2xl flex flex-col items-center">
            {isCameraActive && (
              <div className="w-full">
                <CameraCapture
                  ref={cameraRef}
                  onCapture={handleStartLivenessScan}
                  isLoading={loading || livenessStep === 'turn_prompt'}
                  showCaptureButton={livenessStep === 'idle'}
                  captureButtonText="Iniciar Escaneo con Prueba de Vida"
                  captureButtonLoadingText="Verificando Identidad y Prueba de Vida..."
                  topHudContent={topStepHud}
                  livenessDirection={expectedDirection}
                  livenessActive={livenessStep === 'turn_prompt'}
                />

                {/* MODAL / TARJETA GLASSMORPHISM DE PRUEBA DE VIDA (Paso 2 y Validación) */}
                {livenessStep === 'turn_prompt' && expectedDirection && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mt-3.5 w-full backdrop-blur-md bg-slate-900/85 border border-emerald-500/35 rounded-2xl p-4 shadow-2xl animate-fade-in"
                  >
                    {/* Barra de progreso por pasos */}
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Paso 2 de 2 • Prueba de Vida</span>
                      </span>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                        {expectedDirection === 'izquierda' ? '← Izquierda' : 'Derecha →'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 mb-3.5">
                      <div className="h-1.5 rounded-full bg-emerald-500" />
                      <div className="h-1.5 rounded-full bg-slate-700 overflow-hidden">
                        <div className="h-full bg-emerald-400 rounded-full animate-liveness-progress" />
                      </div>
                    </div>

                    {/* Guía visual con SVG animado + Instrucción de alto contraste */}
                    <div className="flex items-center gap-3.5">
                      <LivenessDirectionSvg direction={expectedDirection} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm sm:text-base font-bold text-white leading-snug">
                          Gira levemente a la {expectedDirection}
                        </p>
                        <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                          Mantén tu rostro visible en el visor; la captura 3D es automática.
                        </p>
                      </div>
                    </div>

                    {/* Acción táctil opcional sin colores estridentes */}
                    <button
                      type="button"
                      onClick={handleCompleteLivenessTurn}
                      className="mt-3.5 w-full py-2.5 px-4 bg-slate-800/90 hover:bg-slate-700/90 border border-slate-600/80 text-slate-100 font-semibold rounded-xl transition active:scale-[0.99] flex items-center justify-center gap-2 text-xs sm:text-sm"
                    >
                      <ScanFace className="w-4 h-4 text-emerald-400" />
                      <span>Capturar giro ahora</span>
                    </button>
                  </div>
                )}

                {livenessStep === 'verifying' && (
                  <div className="mt-3.5 w-full backdrop-blur-md bg-slate-900/85 border border-slate-700/80 rounded-2xl p-4 shadow-xl flex items-center gap-3 animate-fade-in">
                    <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
                      <RefreshCw className="w-5 h-5 animate-spin" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-white">
                        Verificando identidad y movimiento 3D...
                      </p>
                      <p className="text-xs text-slate-400">
                        Validando huella facial contra colaboradores activos
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Mensajes de Alerta / Error (Tonos rose integrados al sistema) */}
            {errorMessage && (
              <div className="w-full mt-3.5 p-3.5 backdrop-blur-md bg-rose-500/15 border border-rose-500/35 text-rose-200 rounded-2xl flex items-start gap-2.5 text-xs sm:text-sm animate-fade-in">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-400" />
                <div className="flex-1">
                  <p className="font-bold text-rose-100">Verificación no completada</p>
                  <p className="text-rose-200/90 mt-0.5">{errorMessage}</p>
                </div>
              </div>
            )}

            {/* Indicador inferior de GPS y Progreso */}
            <div className="w-full mt-3 pt-2.5 border-t border-slate-700/60 flex items-center justify-between text-xs text-slate-400 px-0.5">
              <span className="flex items-center gap-1.5">
                <MapPin className={`w-3.5 h-3.5 ${gpsLocation ? 'text-emerald-400' : 'text-amber-400'}`} />
                <span>{gpsLocation ? 'GPS Calibrado' : 'Ubicación On-Premise'}</span>
              </span>
              <span className="text-emerald-400 font-semibold">
                {livenessStep === 'turn_prompt'
                  ? 'Paso 2 de 2 • Giro activo'
                  : livenessStep === 'verifying'
                  ? 'Procesando...'
                  : 'Paso 1 de 2 • Mira al frente'}
              </span>
            </div>
          </div>
        )}
      </main>

      {/* 3. Pie de Página Discreto con Enlace a Acceso Administrativo */}
      <footer className="text-center pt-3 pb-1 text-xs text-slate-500">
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
