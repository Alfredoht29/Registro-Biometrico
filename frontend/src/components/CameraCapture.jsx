import React, { useRef, useEffect, useState, useImperativeHandle, forwardRef } from 'react';
import { Camera, RefreshCw, AlertCircle } from 'lucide-react';

const CameraCapture = forwardRef(({
  onCapture,
  showGuide = true,
  isLoading = false,
  showCaptureButton = true,
  captureButtonText = 'Escanear y Validar Rostro',
  captureButtonLoadingText = 'Verificando Identidad Biométrica...',
  captureButtonClassName = 'mt-4 w-full py-3.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl transition shadow-lg active:scale-95 flex items-center justify-center gap-2 text-sm sm:text-base disabled:opacity-50',
  topHudContent = null,
  livenessDirection = null, // 'izquierda' | 'derecha' | null
  livenessActive = false,
  overlayContent = null
}, ref) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const [hasPermission, setHasPermission] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [facingMode, setFacingMode] = useState('user'); // 'user' (frontal) o 'environment' (trasera)
  const [isReady, setIsReady] = useState(false);

  const startCamera = async () => {
    setIsReady(false);
    setErrorMessage('');

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
    }

    try {
      const constraints = {
        audio: false,
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          videoRef.current
            .play()
            .then(() => {
              setIsReady(true);
              setHasPermission(true);
            })
            .catch((err) => {
              console.warn('Autoplay demorado:', err);
              setIsReady(true);
            });
        };
      }
    } catch (err) {
      console.error('Error al acceder a la cámara:', err);
      setHasPermission(false);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setErrorMessage('Permiso de acceso a la cámara denegado por el usuario.');
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        setErrorMessage('No se detectó cámara en este dispositivo.');
      } else {
        setErrorMessage(`No se pudo iniciar la cámara: ${err.message || 'Error desconocido'}`);
      }
    }
  };

  useEffect(() => {
    startCamera();
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, [facingMode]);

  const toggleFacingMode = () => {
    setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
  };

  const grabFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (!video || !canvas || !isReady) {
      return null;
    }

    const width = video.videoWidth || 640;
    const height = video.videoHeight || 480;

    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (facingMode === 'user') {
      ctx.save();
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, width, height);
      ctx.restore();
    } else {
      ctx.drawImage(video, 0, 0, width, height);
    }

    return canvas.toDataURL('image/jpeg', 0.85);
  };

  const captureFrame = () => {
    if (isLoading) return null;
    const dataUrl = grabFrame();
    if (dataUrl && onCapture) {
      onCapture(dataUrl);
    }
    return dataUrl;
  };

  useImperativeHandle(ref, () => ({
    capture: grabFrame,
    restart: startCamera,
  }));

  return (
    <div className="w-full flex flex-col items-center">
      <div className="relative w-full aspect-[4/3] min-h-[260px] bg-slate-950 rounded-2xl overflow-hidden shadow-xl border border-slate-700/80">
        {/* Video en vivo (playsInline, autoPlay, muted para iOS Safari / Android Chrome) */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover transition-opacity duration-300 ${
            isReady ? 'opacity-100' : 'opacity-0'
          } ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
        />

        {/* Canvas oculto para compresión */}
        <canvas ref={canvasRef} className="hidden" />

        {/* Guía Visual Ovalada despejada (nunca obstruye el rostro) */}
        {showGuide && isReady && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            {/* Indicador lateral izquierdo fuera del óvalo durante giro a la izquierda */}
            {livenessActive && livenessDirection === 'izquierda' && (
              <div className="mr-2.5 sm:mr-4 backdrop-blur-md bg-slate-900/80 border border-emerald-400/60 text-emerald-300 rounded-2xl p-2 sm:p-2.5 shadow-xl animate-nudge-left">
                <svg className="w-6 h-6 sm:w-7 sm:h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M19 12H5" />
                  <path d="M12 19l-7-7 7-7" />
                </svg>
              </div>
            )}

            <div
              className={`relative w-40 h-52 sm:w-48 sm:h-64 rounded-[50%/60%] transition-all duration-300 shadow-[0_0_0_9999px_rgba(15,23,42,0.42)] ${
                livenessActive
                  ? 'border-2 border-emerald-400 ring-4 ring-emerald-500/20'
                  : 'border-2 border-white/75'
              }`}
            >
              {/* Esquinas sutiles de escáner biométrico sin tapar ojos/boca/nariz */}
              {!livenessActive && (
                <div className="absolute -bottom-6 inset-x-0 flex justify-center">
                  <span className="text-[10px] font-medium tracking-wide text-slate-200/90 backdrop-blur-md bg-slate-900/75 border border-slate-700/70 px-2.5 py-0.5 rounded-full">
                    Centra tu rostro en el óvalo
                  </span>
                </div>
              )}
            </div>

            {/* Indicador lateral derecho fuera del óvalo durante giro a la derecha */}
            {livenessActive && livenessDirection === 'derecha' && (
              <div className="ml-2.5 sm:ml-4 backdrop-blur-md bg-slate-900/80 border border-emerald-400/60 text-emerald-300 rounded-2xl p-2 sm:p-2.5 shadow-xl animate-nudge-right">
                <svg className="w-6 h-6 sm:w-7 sm:h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14" />
                  <path d="M12 5l7 7-7 7" />
                </svg>
              </div>
            )}
          </div>
        )}

        {/* HUD Superior Translúcido (Paso 1 / Paso 2 sin tapar el rostro) */}
        {topHudContent && isReady && (
          <div className="absolute top-2.5 left-2.5 right-12 pointer-events-none z-10">
            {topHudContent}
          </div>
        )}

        {/* Overlay inferior opcional */}
        {overlayContent && isReady && (
          <div className="absolute inset-x-0 bottom-2.5 px-2.5 pointer-events-none flex justify-center z-10">
            {overlayContent}
          </div>
        )}

        {/* Carga Inicial */}
        {!isReady && !errorMessage && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900 text-white p-6 text-center">
            <RefreshCw className="w-8 h-8 animate-spin text-blue-400 mb-3" />
            <p className="text-sm font-medium">Iniciando cámara...</p>
            <p className="text-xs text-slate-400 mt-1">Concede permisos de cámara en el navegador</p>
          </div>
        )}

        {/* Error de Permisos */}
        {errorMessage && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/95 text-white p-6 text-center">
            <AlertCircle className="w-10 h-10 text-rose-500 mb-2" />
            <p className="text-sm font-semibold text-rose-200">Error de Cámara</p>
            <p className="text-xs text-slate-300 mt-1 mb-3 max-w-xs">{errorMessage}</p>
            <button
              type="button"
              onClick={startCamera}
              className="flex items-center space-x-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reintentar</span>
            </button>
          </div>
        )}

        {/* Botón para Alternar Cámara Frontal/Trasera */}
        {isReady && (
          <button
            type="button"
            onClick={toggleFacingMode}
            title="Cambiar de cámara"
            className="absolute top-2.5 right-2.5 p-2 bg-slate-900/75 hover:bg-slate-900/95 border border-slate-700/70 text-slate-200 rounded-full backdrop-blur-md transition shadow-md z-20"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Botón de Captura / Reconocimiento */}
      {showCaptureButton && isReady && (
        <button
          type="button"
          onClick={captureFrame}
          disabled={isLoading}
          className={captureButtonClassName}
        >
          {isLoading ? (
            <>
              <RefreshCw className="w-5 h-5 animate-spin" />
              <span>{captureButtonLoadingText}</span>
            </>
          ) : (
            <>
              <Camera className="w-5 h-5" />
              <span>{captureButtonText}</span>
            </>
          )}
        </button>
      )}
    </div>
  );
});

export default CameraCapture;
