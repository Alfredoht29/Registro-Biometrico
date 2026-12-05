/**
 * Utilidad ligera y 100% local de retroalimentación sonora para el Kiosko Biométrico.
 * Usa exclusivamente Web Audio API: acorde armónico tipo auto eléctrico (AVAS) + tonos de confirmación.
 */

const MUTE_STORAGE_KEY = 'kiosk_audio_muted';

function readInitialMuted() {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

class AudioFeedback {
  constructor() {
    this._ctx = null;
    this._muted = readInitialMuted();
    this._sustainedNodes = null;
  }

  get muted() {
    return this._muted;
  }

  set muted(value) {
    const next = Boolean(value);
    this._muted = next;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(MUTE_STORAGE_KEY, String(next));
      } catch {
        // Ignorar errores en modo privado
      }
      if (next) {
        this.stopSustainedBeep();
      }
    }
  }

  toggleMuted() {
    this.muted = !this._muted;
    return this._muted;
  }

  _getAudioContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this._ctx) {
      this._ctx = new AudioCtx();
    }
    return this._ctx;
  }

  /** Desbloqueo obligatorio dentro de un onClick para iOS Safari y Chrome móvil. */
  unlock() {
    try {
      const ctx = this._getAudioContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      if (ctx && ctx.state !== 'closed') {
        const buffer = ctx.createBuffer(1, 1, 22050);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(0);
      }
    } catch {
      // Fallo silencioso
    }
  }

  _playTone({ freq, durationMs, type = 'sine', volume = 0.35, delayMs = 0 }) {
    if (this._muted) return;
    try {
      const ctx = this._getAudioContext();
      if (!ctx || ctx.state === 'closed') return;

      const scheduleTone = () => {
        try {
          const startAt = ctx.currentTime + delayMs / 1000;
          const durationSec = Math.max(0.04, durationMs / 1000);
          const endAt = startAt + durationSec;

          const osc = ctx.createOscillator();
          const gain = ctx.createGain();

          osc.type = type;
          osc.frequency.setValueAtTime(freq, startAt);

          gain.gain.setValueAtTime(0.0001, startAt);
          gain.gain.linearRampToValueAtTime(volume, startAt + Math.min(0.015, durationSec * 0.2));
          gain.gain.exponentialRampToValueAtTime(0.0001, endAt);

          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.start(startAt);
          osc.stop(endAt + 0.02);
        } catch {
          // Ignorar errores de audio
        }
      };

      if (ctx.state === 'suspended') {
        ctx.resume().then(scheduleTone).catch(() => {});
      } else {
        scheduleTone();
      }
    } catch {
      // Ignorar
    }
  }

  /**
   * Inicia un zumbido armónico sostenido estilo auto eléctrico (AVAS):
   * Acorde abierto (C4 + G4 + D5) con leve desafinación (chorus), filtro cálido
   * y pulsación suave (LFO a 1.8 Hz) mientras dura el escaneo.
   */
  startSustainedBeep(volume = 0.16) {
    this.stopSustainedBeep();
    if (this._muted) return;

    try {
      const ctx = this._getAudioContext();
      if (!ctx || ctx.state === 'closed') return;

      const startPad = () => {
        if (this._muted || this._sustainedNodes) return;
        try {
          const now = ctx.currentTime;

          // Ganancia maestra con fade-in suave
          const masterGain = ctx.createGain();
          masterGain.gain.setValueAtTime(0.0001, now);
          masterGain.gain.linearRampToValueAtTime(volume, now + 0.18);

          // Filtro paso bajos para redondear el sonido (cálido, sin agudos molestos)
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(950, now);
          filter.Q.setValueAtTime(0.8, now);

          // LFO lento (1.8 Hz) para el efecto de "respiración" tipo EV en reversa
          const lfo = ctx.createOscillator();
          const lfoGain = ctx.createGain();
          lfo.type = 'sine';
          lfo.frequency.setValueAtTime(1.8, now);
          lfoGain.gain.setValueAtTime(volume * 0.22, now);
          lfo.connect(lfoGain);
          lfoGain.connect(masterGain.gain);

          // Acorde armónico abierto (C4, G4, D5) con ligero detune para amplitud
          const voices = [
            { freq: 261.63, type: 'triangle', detune: 0, gain: 0.45 },  // C4 (cuerpo)
            { freq: 392.00, type: 'sine', detune: 4, gain: 0.35 },      // G4 (quinta)
            { freq: 587.33, type: 'sine', detune: -4, gain: 0.20 },     // D5 (brillo suave)
          ];

          const oscs = voices.map((v) => {
            const osc = ctx.createOscillator();
            const voiceGain = ctx.createGain();
            osc.type = v.type;
            osc.frequency.setValueAtTime(v.freq, now);
            osc.detune.setValueAtTime(v.detune, now);
            voiceGain.gain.setValueAtTime(v.gain, now);

            osc.connect(voiceGain);
            voiceGain.connect(filter);
            osc.start(now);
            return osc;
          });

          filter.connect(masterGain);
          masterGain.connect(ctx.destination);
          lfo.start(now);

          this._sustainedNodes = { oscs, lfo, masterGain };
        } catch {
          // Ignorar
        }
      };

      if (ctx.state === 'suspended') {
        ctx.resume().then(startPad).catch(() => {});
      } else {
        startPad();
      }
    } catch {
      // Ignorar
    }
  }

  /** Detiene el sonido armónico con un fade-out suave de 150 ms. */
  stopSustainedBeep() {
    const nodes = this._sustainedNodes;
    this._sustainedNodes = null;
    if (!nodes) return;

    const { oscs, lfo, masterGain } = nodes;
    try {
      const ctx = this._ctx;
      if (ctx && ctx.state !== 'closed') {
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(Math.max(masterGain.gain.value, 0.0001), now);
        masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
        const stopAt = now + 0.17;
        oscs.forEach((osc) => osc.stop(stopAt));
        lfo.stop(stopAt);
      } else {
        oscs.forEach((osc) => osc.stop());
        lfo.stop();
      }
    } catch {
      // Los osciladores ya estaban detenidos
    }
  }

  /** Bip corto de confirmación (ej. al activar audio). */
  beepStep() {
    this._playTone({ freq: 880, durationMs: 120, type: 'sine', volume: 0.28 });
  }

  /** Acento suave al completar el giro (en la misma tonalidad de Do mayor). */
  beepTurnDone() {
    this._playTone({ freq: 523.25, durationMs: 110, type: 'sine', volume: 0.22, delayMs: 0 });
    this._playTone({ freq: 783.99, durationMs: 150, type: 'sine', volume: 0.25, delayMs: 95 });
  }

  /** Detiene el zumbido armónico y reproduce el arpegio de éxito. */
  beepSuccess() {
    this.stopSustainedBeep();
    this._playTone({ freq: 523.25, durationMs: 140, type: 'sine', volume: 0.30, delayMs: 80 });
    this._playTone({ freq: 659.25, durationMs: 160, type: 'sine', volume: 0.33, delayMs: 170 });
    this._playTone({ freq: 783.99, durationMs: 220, type: 'sine', volume: 0.36, delayMs: 260 });
    this._playTone({ freq: 1046.5, durationMs: 320, type: 'sine', volume: 0.38, delayMs: 340 });
  }

  /** Detiene el zumbido armónico y reproduce el tono de error. */
  beepError() {
    this.stopSustainedBeep();
    this._playTone({ freq: 220, durationMs: 280, type: 'triangle', volume: 0.38, delayMs: 60 });
  }

  // Compatibilidad con llamadas previas
  cancelSpeech() {
    this.stopSustainedBeep();
  }

  speak() {}
}

export const audioFeedback = new AudioFeedback();
export default audioFeedback;