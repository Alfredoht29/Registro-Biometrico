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
import { audioFeedback } from '../utils/audioFeedback';

const FRONTAL_PREP_MS = 1500;
const TURN_PROMPT_MS = 3500;
const RETURN_FRONT_MS = 1200;

function getFreshGpsPosition() {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(
        new Error(
          'Tu navegador no soporta geolocalización GPS. Usa Chrome o Safari actualizado y habilita los permisos de ubicación para registrar tu asistencia.'
        )
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const latitude = pos?.coords?.latitude;
        const longitude = pos?.coords?.longitude;
        const isValidCoords =
          typeof latitude === 'number' &&
          typeof longitude === 'number' &&
          Number.isFinite(latitude) &&
          Number.isFinite(longitude) &&
          latitude >= -90 &&
          latitude <= 90 &&
          longitude >= -180 &&
          longitude <= 180 &&
          !(latitude === 0 && longitude === 0);

        if (!isValidCoords) {
          reject(
            new Error(
              'No se obtuvieron coordenadas GPS válidas. Activa la ubicación en tu dispositivo e intenta nuevamente.'
            )
          );
          return;
        }

        resolve({ latitude, longitude });
      },
      (err) => {
        if (err && err.code === err.PERMISSION_DENIED) {
          reject(
            new Error(
              'Ubicación GPS obligatoria: permiso denegado. En Chrome toca el ícono de candado/ajustes junto a la URL > Permisos > Ubicación > Permitir. En Safari (iOS) ve a Ajustes > Privacidad y seguridad > Localización > Sitios web de Safari > Permitir, luego recarga e intenta de nuevo.'
            )
          );
        } else if (err && err.code === err.TIMEOUT) {
          reject(
            new Error(
              'Tiempo de espera agotado al obtener tu ubicación GPS. Activa la ubicación de alta precisión en tu dispositivo, verifica los permisos en Chrome/Safari e intenta de nuevo.'
            )
          );
        } else {
          reject(
            new Error(
              'No fue posible obtener tu ubicación GPS actual. Verifica que los servicios de ubicación estén activos y permitidos en Chrome/Safari para poder checar.'
            )
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 0,
      }
    );
  });
}

function SpeakerToggleIcon({ muted }) {
  if (muted) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="w-4 h-4 sm:w-5 sm:h-5"
        aria-hidden="true"
      >
        <path d="M11 5L6 9H2v6h4l5 4V5z" />
        <line x1="22" y1="9" x2="16" y2="15" />
        <line x1="16" y1="9" x2="22" y2="15" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-4 h-4 sm:w-5 sm:h-5"
      aria-hidden="true"
    >
      <path d="M11 5L6 9H2v6h4l5 4V5z" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  );
}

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
  const [tenantBlockError, setTenantBlockError] = useState(null);
  const [logoError, setLogoError] = useState(false);
  const [statusType, setStatusType] = useState('IN'); // 'IN' o 'OUT'
  const [gpsLocation, setGpsLocation] = useState(null);
  const [isAcquiringGps, setIsAcquiringGps] = useState(false);
  const [loading, setLoading] = useState(false);
  const [successResult, setSuccessResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [isCameraActive, setIsCameraActive] = useState(true);
  const [isMuted, setIsMuted] = useState(() => audioFeedback.muted);

  // Estados de Prueba de Vida Activa Pausada (4 Pasos)
  const [livenessStep, setLivenessStep] = useState('idle'); // 'idle' | 'frontal_prep' | 'turn_prompt' | 'return_front'
  const [expectedDirection, setExpectedDirection] = useState(null); // 'izquierda' | 'derecha'
  const cameraRef = useRef(null);
  const frontalFrameRef = useRef(null);
  const directionRef = useRef(null);
  const gpsLocationRef = useRef(null);
  const livenessTimerRef = useRef(null);
  const resetTimerRef = useRef(null);
  const scanSessionRef = useRef(0);

  const isScanBusy = loading || isAcquiringGps || livenessStep !== 'idle';

  const handleToggleMute = () => {
    const nextMuted = audioFeedback.toggleMuted();
    setIsMuted(nextMuted);
    if (!nextMuted) {
      audioFeedback.unlock();
      audioFeedback.beepStep();
    }
  };

  // Cargar configuración de Tenant Whitelabel (público) y aplicar variable CSS --primary-color
  useEffect(() => {
    async function loadConfig() {
      try {
        const config = await api.getConfig();
        if (config) {
          const resolvedName = config.name || config.company_name || 'Control de Asistencia Biométrico';
          const resolvedColor = config.primary_color || '#2563eb';
          setTenantConfig({
            ...config,
            company_name: resolvedName,
            primary_color: resolvedColor,
          });
          document.documentElement.style.setProperty('--primary-color', resolvedColor);
          setLogoError(false);
          setTenantBlockError(null);
        }
      } catch (err) {
        if (err && (err.status === 404 || err.status === 403)) {
          setTenantBlockError(err.message);
          setIsCameraActive(false);
        } else {
          console.warn('Usando configuración por defecto en kiosko:', err);
        }
      }
    }
    loadConfig();
  }, []);

  useEffect(() => {
    setLogoError(false);
  }, [tenantConfig.logo_url]);

  useEffect(() => {
    return () => {
      scanSessionRef.current += 1;
      if (livenessTimerRef.current) {
        clearTimeout(livenessTimerRef.current);
      }
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
      audioFeedback.stopSustainedBeep();
    };
  }, []);

  // Paso 0 (GPS en tiempo real) -> Paso 1 (1500 ms): Obtener GPS fresco, iniciar beep sostenido y capturar frame_frontal
  const handleStartLivenessScan = async (fallbackFrontalBase64) => {
    if (loading || isAcquiringGps || livenessStep !== 'idle') return;

    // Crítico para iOS Safari y Chrome móvil: desbloquear dentro del evento onClick
    audioFeedback.unlock();

    const sessionId = ++scanSessionRef.current;

    if (livenessTimerRef.current) {
      clearTimeout(livenessTimerRef.current);
      livenessTimerRef.current = null;
    }
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }

    setErrorMessage(null);
    setSuccessResult(null);
    setExpectedDirection(null);
    setGpsLocation(null);
    gpsLocationRef.current = null;
    frontalFrameRef.current = null;
    directionRef.current = null;

    setIsAcquiringGps(true);
    let freshGps;
    try {
      freshGps = await getFreshGpsPosition();
    } catch (gpsErr) {
      if (scanSessionRef.current !== sessionId) return;
      setIsAcquiringGps(false);
      audioFeedback.beepError();
      setErrorMessage(
        gpsErr?.message ||
          'Ubicación GPS obligatoria: activa los permisos de ubicación en tu navegador (Chrome/Safari) para poder checar.'
      );
      return;
    }

    if (scanSessionRef.current !== sessionId) return;

    gpsLocationRef.current = freshGps;
    setGpsLocation(freshGps);
    setIsAcquiringGps(false);

    setLivenessStep('frontal_prep');
    // Beep sostenido activo durante todo el proceso hasta obtener resultado
    audioFeedback.startSustainedBeep();

    livenessTimerRef.current = setTimeout(() => {
      if (scanSessionRef.current !== sessionId) return;

      const capturedFrontal =
        (cameraRef.current ? cameraRef.current.capture() : null) || fallbackFrontalBase64;

      if (!capturedFrontal) {
        setLivenessStep('idle');
        audioFeedback.beepError();
        setErrorMessage('No se pudo capturar el rostro de frente. Verifica la cámara e intenta de nuevo.');
        return;
      }

      frontalFrameRef.current = capturedFrontal;

      // Paso 2 (3500 ms): Instrucción aleatoria de giro de cabeza con tiempo de gracia para estabilizar
      const randomDirection = Math.random() < 0.5 ? 'izquierda' : 'derecha';
      directionRef.current = randomDirection;
      setExpectedDirection(randomDirection);
      setLivenessStep('turn_prompt');

      livenessTimerRef.current = setTimeout(() => {
        if (scanSessionRef.current !== sessionId) return;
        handleCompleteLivenessTurn(sessionId);
      }, TURN_PROMPT_MS);
    }, FRONTAL_PREP_MS);
  };

  // Paso 2 -> Paso 3 (1200 ms) -> Paso 4: Captura del giro, regreso al frente y validación backend
  const handleCompleteLivenessTurn = async (explicitSessionId) => {
    const sessionId = typeof explicitSessionId === 'number' ? explicitSessionId : scanSessionRef.current;
    if (scanSessionRef.current !== sessionId) return;

    if (livenessTimerRef.current) {
      clearTimeout(livenessTimerRef.current);
      livenessTimerRef.current = null;
    }

    const frameFrontal = frontalFrameRef.current;
    const direction = directionRef.current;
    const currentGps = gpsLocationRef.current;
    const frameGiro = cameraRef.current ? cameraRef.current.capture() : null;

    if (!frameFrontal || !frameGiro || !direction) {
      setLivenessStep('idle');
      audioFeedback.beepError();
      setErrorMessage('No se pudo capturar la secuencia de prueba de vida. Intenta de nuevo.');
      return;
    }

    if (!currentGps) {
      setLivenessStep('idle');
      audioFeedback.beepError();
      setErrorMessage(
        'Ubicación GPS obligatoria: activa los permisos de ubicación en tu dispositivo para registrar tu asistencia.'
      );
      return;
    }

    // Acento breve al completar el giro mientras el beep sostenido continúa hasta terminar
    audioFeedback.beepTurnDone();

    // Paso 3: Regreso al frente (1200 ms) en paralelo con el envío al backend
    setLivenessStep('return_front');
    setLoading(true);
    setErrorMessage(null);

    const minReturnDelay = new Promise((resolve) => {
      livenessTimerRef.current = setTimeout(resolve, RETURN_FRONT_MS);
    });

    try {
      const [response] = await Promise.all([
        api.checkIn({
          frameFrontal,
          frameGiro,
          expectedDirection: direction,
          latitude: currentGps.latitude,
          longitude: currentGps.longitude,
          status: statusType,
          source: 'web_mobile',
        }),
        minReturnDelay,
      ]);

      if (scanSessionRef.current !== sessionId) return;

      // Paso 4: Detiene el beep sostenido y reproduce sonido de éxito
      audioFeedback.beepSuccess();

      setSuccessResult(response);
      setIsCameraActive(false);
      setLivenessStep('idle');

      resetTimerRef.current = setTimeout(() => {
        if (scanSessionRef.current === sessionId) {
          handleReset();
        }
      }, 7000);
    } catch (err) {
      await minReturnDelay;
      if (scanSessionRef.current !== sessionId) return;

      // Paso 4: Detiene el beep sostenido y reproduce tono de error
      audioFeedback.beepError();
      setErrorMessage(err.message || 'Error al procesar el reconocimiento facial y prueba de vida.');
      setLivenessStep('idle');
    } finally {
      if (scanSessionRef.current === sessionId) {
        setLoading(false);
      }
    }
  };

  const handleReset = () => {
    scanSessionRef.current += 1;
    if (livenessTimerRef.current) {
      clearTimeout(livenessTimerRef.current);
      livenessTimerRef.current = null;
    }
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
    audioFeedback.stopSustainedBeep();
    gpsLocationRef.current = null;
    setGpsLocation(null);
    setIsAcquiringGps(false);
    setSuccessResult(null);
    setErrorMessage(null);
    setLivenessStep('idle');
    setExpectedDirection(null);
    setLoading(false);
    setIsCameraActive(true);
  };

  // HUD compacto superior dentro del visor (nunca cubre el rostro del usuario)
  const topStepHud = (
    <div className="inline-flex items-center gap-2.5 backdrop-blur-md bg-slate-900/80 border border-slate-700/80 rounded-2xl px-3 py-1.5 shadow-lg transition-all duration-300 max-w-full">
      <span
        className={`w-2 h-2 rounded-full shrink-0 ${
          livenessStep === 'frontal_prep'
            ? 'bg-sky-400 animate-ping'
            : livenessStep === 'turn_prompt'
            ? 'bg-emerald-400 animate-ping'
            : livenessStep === 'return_front'
            ? 'bg-blue-400 animate-pulse'
            : 'bg-emerald-400'
        }`}
      />
      <div className="min-w-0">
        <span className="text-[11px] sm:text-xs font-semibold text-slate-100 block truncate">
          {livenessStep === 'frontal_prep'
            ? 'Paso 1 de 3: Mira de frente a la cámara'
            : livenessStep === 'turn_prompt' && expectedDirection
            ? `Paso 2 de 3: Gira lentamente a la ${expectedDirection}`
            : livenessStep === 'return_front'
            ? 'Paso 3 de 3: Vuelve a mirar a la cámara'
            : 'Listo • Mira de frente al iniciar'}
        </span>
      </div>
    </div>
  );

  if (tenantBlockError) {
    return (
      <div className="min-h-screen bg-slate-900 text-slate-100 flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full bg-slate-800 border border-slate-700 rounded-2xl p-6 text-center shadow-2xl">
          <DefaultLogo className="h-20 w-20 text-slate-400 mx-auto mb-3" />
          <h1 className="text-xl font-bold text-white mb-2">Acceso No Disponible</h1>
          <p className="text-sm text-slate-300">{tenantBlockError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-slate-900 text-slate-100 flex flex-col justify-between p-4 sm:p-6 font-sans select-none">
      {/* Botón discreto de silencio en esquina superior derecha */}
      <button
        type="button"
        onClick={handleToggleMute}
        aria-label={isMuted ? 'Activar tonos de escaneo' : 'Silenciar tonos de escaneo'}
        aria-pressed={isMuted}
        title={isMuted ? 'Audio silenciado (clic para activar)' : 'Audio activo (clic para silenciar)'}
        className={`fixed top-3.5 right-3.5 sm:top-5 sm:right-5 z-30 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border backdrop-blur-md text-xs font-semibold transition shadow-lg active:scale-95 ${
          isMuted
            ? 'bg-slate-800/85 border-slate-700 text-slate-400 hover:text-slate-200'
            : 'bg-slate-800/85 border-emerald-500/40 text-emerald-300 hover:bg-slate-800'
        }`}
      >
        <SpeakerToggleIcon muted={isMuted} />
        <span className="hidden sm:inline">{isMuted ? 'Silenciado' : 'Audio'}</span>
      </button>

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
            disabled={isScanBusy}
            onClick={() => {
              audioFeedback.unlock();
              setStatusType('IN');
            }}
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
            disabled={isScanBusy}
            onClick={() => {
              audioFeedback.unlock();
              setStatusType('OUT');
            }}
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
              {successResult.status === 'IN'
                ? successResult.is_late
                  ? 'Entrada Registrada (Con Retardo)'
                  : 'Entrada Registrada'
                : 'Salida Registrada'}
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
                  {new Date(successResult.timestamp).toLocaleString('es-MX', { timeZone: 'America/Mexico_City' })}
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
              style={{ backgroundColor: 'var(--primary-color, #2563eb)' }}
              className="w-full py-3 hover:opacity-95 text-white font-semibold rounded-xl transition flex items-center justify-center gap-2 shadow-lg"
            >
              <RefreshCw className="w-4 h-4" />
              Siguiente Marcaje
            </button>
          </div>
        ) : (
          /* Visor de Cámara y Modal Glassmorphism de Prueba de Vida */
          <div className="w-full bg-slate-800/75 backdrop-blur-md border border-slate-700/80 rounded-2xl p-3.5 sm:p-4 shadow-2xl flex flex-col items-center">
            {isCameraActive && (
              <div className="w-full">
                <CameraCapture
                  ref={cameraRef}
                  onCapture={handleStartLivenessScan}
                  isLoading={isScanBusy}
                  showCaptureButton={livenessStep === 'idle'}
                  captureButtonText="Iniciar Escaneo con Prueba de Vida"
                  captureButtonLoadingText={
                    isAcquiringGps
                      ? 'Obteniendo ubicación GPS...'
                      : 'Verificando Identidad y Prueba de Vida...'
                  }
                  topHudContent={topStepHud}
                  livenessDirection={expectedDirection}
                  livenessActive={livenessStep === 'turn_prompt'}
                />

                {/* PASO 1: PREPARACIÓN Y CAPTURA FRONTAL (1500 ms) */}
                {livenessStep === 'frontal_prep' && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mt-3.5 w-full backdrop-blur-md bg-slate-900/85 border border-sky-500/35 rounded-2xl p-4 shadow-2xl animate-fade-in"
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-400">
                        <ScanFace className="w-3.5 h-3.5" />
                        <span>Paso 1 de 3 • Captura Frontal</span>
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">1.5 s</span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 mb-3.5">
                      <div className="h-1.5 rounded-full bg-slate-700 overflow-hidden">
                        <div
                          key="progress-step-1"
                          className="h-full bg-sky-400 rounded-full animate-liveness-progress"
                          style={{ animationDuration: `${FRONTAL_PREP_MS}ms` }}
                        />
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-700" />
                      <div className="h-1.5 rounded-full bg-slate-700" />
                    </div>

                    <p className="text-sm sm:text-base font-bold text-white leading-snug">
                      Mira de frente a la cámara
                    </p>
                    <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                      Mantén tu rostro centrado dentro del óvalo mientras dura el escaneo.
                    </p>
                  </div>
                )}

                {/* PASO 2: GIRO DE CABEZA (3500 ms con tiempo de gracia para estabilizar) */}
                {livenessStep === 'turn_prompt' && expectedDirection && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mt-3.5 w-full backdrop-blur-md bg-slate-900/85 border border-emerald-500/35 rounded-2xl p-4 shadow-2xl animate-fade-in"
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Paso 2 de 3 • Prueba de Vida</span>
                      </span>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                        {expectedDirection === 'izquierda' ? '← Izquierda' : 'Derecha →'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 mb-3.5">
                      <div className="h-1.5 rounded-full bg-emerald-500" />
                      <div className="h-1.5 rounded-full bg-slate-700 overflow-hidden">
                        <div
                          key="progress-step-2"
                          className="h-full bg-emerald-400 rounded-full animate-liveness-progress"
                          style={{ animationDuration: `${TURN_PROMPT_MS}ms` }}
                        />
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-700" />
                    </div>

                    <div className="flex items-center gap-3.5">
                      <LivenessDirectionSvg direction={expectedDirection} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm sm:text-base font-bold text-white leading-snug">
                          Ahora gira lentamente tu cabeza a la {expectedDirection}
                        </p>
                        <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                          Gira con calma y mantén la cabeza quieta un instante hasta escuchar el tono de confirmación.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCompleteLivenessTurn()}
                      className="mt-3.5 w-full py-2.5 px-4 bg-slate-800/90 hover:bg-slate-700/90 border border-slate-600/80 text-slate-100 font-semibold rounded-xl transition active:scale-[0.99] flex items-center justify-center gap-2 text-xs sm:text-sm"
                    >
                      <ScanFace className="w-4 h-4 text-emerald-400" />
                      <span>Capturar giro ahora</span>
                    </button>
                  </div>
                )}

                {/* PASO 3: REGRESO AL FRENTE Y VALIDACIÓN (1200 ms) */}
                {livenessStep === 'return_front' && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mt-3.5 w-full backdrop-blur-md bg-slate-900/85 border border-blue-500/35 rounded-2xl p-4 shadow-xl animate-fade-in"
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Paso 3 de 3 • Validación</span>
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">Verificando...</span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 mb-3.5">
                      <div className="h-1.5 rounded-full bg-emerald-500" />
                      <div className="h-1.5 rounded-full bg-emerald-500" />
                      <div className="h-1.5 rounded-full bg-slate-700 overflow-hidden">
                        <div
                          key="progress-step-3"
                          className="h-full bg-blue-400 rounded-full animate-liveness-progress"
                          style={{ animationDuration: `${RETURN_FRONT_MS}ms` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl bg-blue-500/15 border border-blue-500/30 text-blue-400">
                        <RefreshCw className="w-5 h-5 animate-spin" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-white">
                          Listo, vuelve a mirar a la cámara
                        </p>
                        <p className="text-xs text-slate-400">
                          Validando huella facial y prueba de vida 3D...
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Mensajes de Alerta / Error */}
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
                <MapPin
                  className={`w-3.5 h-3.5 ${
                    isAcquiringGps
                      ? 'text-sky-400 animate-pulse'
                      : gpsLocation
                      ? 'text-emerald-400'
                      : 'text-amber-400'
                  }`}
                />
                <span>
                  {isAcquiringGps
                    ? 'Obteniendo GPS...'
                    : gpsLocation
                    ? 'GPS Capturado'
                    : 'GPS Obligatorio al marcar'}
                </span>
              </span>
              <span className="text-emerald-400 font-semibold">
                {livenessStep === 'frontal_prep'
                  ? 'Paso 1 de 3 • Mira de frente'
                  : livenessStep === 'turn_prompt'
                  ? 'Paso 2 de 3 • Giro activo'
                  : livenessStep === 'return_front'
                  ? 'Paso 3 de 3 • Regresando al frente'
                  : 'Listo para escanear'}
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