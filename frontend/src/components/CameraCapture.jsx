import React, { useRef, useEffect, useState, useImperativeHandle, forwardRef } from 'react';
import { Camera, RefreshCw, AlertCircle } from 'lucide-react';

const CameraCapture = forwardRef(({
  onCapture,
  showGuide = true,
  isLoading = false,
  showCaptureButton = true,
  captureButtonText = 'Escanear y Validar Rostro',
  captureButtonLoadingText = 'Verificando Identidad Biometrica...',
  captureButtonClassName = 'mt-4 w-full py-3.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl transition shadow-lg active:scale-95 flex items-center justify-center gap-2 text-sm sm:text-base disabled:opacity-50',
  overlayContent = null
}, ref) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const [hasPermission, setHasPermission] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [facingMode, setFacingMode] = useState('user'); // 'user' (frontal) o 'environment' (trasera)
  const [isReady, setIsReady] = useState(false);

  // Iniciar stream de cámara con compatibilidad iOS/Android/Desktop
  const startCamera = async () => {
    setIsReady(false);
    setErrorMessage('');

    // Detener stream anterior si existe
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
      // Espejar horizontalmente igual que la vista previa para que izquierda/derecha coincidan con la pantalla
      ctx.save();
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, width, height);
      ctx.restore();
    } else {
      ctx.drawImage(video, 0, 0, width, height);
    }

    // Exportar a JPEG de calidad ~0.85 (~100-150 KB)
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
      <div className="relative w-full aspect-[4/3] bg-black rounded-2xl overflow-hidden shadow-xl border border-slate-700">
        {/* Video en vivo (playsInline, autoPlay, muted) */}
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

        {/* Guía Visual Ovalada */}
        {showGuide && isReady && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="relative w-48 h-64 sm:w-56 sm:h-72 rounded-[50%/60%] border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)] flex flex-col items-center justify-between p-4">
              <span className="text-[10px] sm:text-[11px] font-semibold tracking-wider uppercase text-white/90 bg-black/50 px-2 py-0.5 rounded-full mt-2">
                Encuadra tu rostro
              </span>
              <div className="w-8 h-8 rounded-full border border-white/40 border-dashed" />
              <span className="text-[10px] text-white/70 bg-black/50 px-2 py-0.5 rounded-full mb-2">
                Mirada al frente
              </span>
            </div>
          </div>
        )}

        {/* Overlay dinámico para instrucciones de prueba de vida */}
        {overlayContent && isReady && (
          <div className="absolute inset-x-0 bottom-3 px-3 pointer-events-none flex justify-center">
            {overlayContent}
          </div>
        )}

        {/* Carga Inicial */}
        {!isReady && !errorMessage && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900 text-white p-6 text-center">
            <RefreshCw className="w-8 h-8 animate-spin text-blue-400 mb-3" />
            <p className="text-sm font-medium">Iniciando cámara...</p>
            <p className="text-xs text-slate-400 mt-1">Conceda permisos de cámara en el navegador</p>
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
            className="absolute top-3 right-3 p-2 bg-black/60 hover:bg-black/80 text-white rounded-full backdrop-blur-sm transition shadow-md"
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
