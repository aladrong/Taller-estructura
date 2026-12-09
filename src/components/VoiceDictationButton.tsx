import React, { useState, useRef, useEffect } from 'react';
import { Mic, Square, Loader2, CheckCircle2, AlertCircle, X } from 'lucide-react';

interface VoiceDictationButtonProps {
  onTranscript: (text: string) => void;
  variant?: 'emerald' | 'indigo';
  compact?: boolean;
  disabled?: boolean;
  label?: string;
}

function getPreferredAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg'
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || '';
}

function formatRecordingDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const VoiceDictationButton: React.FC<VoiceDictationButtonProps> = ({
  onTranscript,
  variant = 'emerald',
  compact = false,
  disabled = false,
  label = 'Dictar por Audio'
}) => {
  const [status, setStatus] = useState<'idle' | 'recording' | 'transcribing'>('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const levelRafRef = useRef<number | null>(null);
  const isCancelledRef = useRef<boolean>(false);

  const cleanupMediaResources = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (levelRafRef.current !== null) {
      window.cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        audioCtxRef.current.close().catch(() => {});
      } catch {}
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    setAudioLevel(0);
  };

  useEffect(() => {
    return () => {
      isCancelledRef.current = true;
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {}
      cleanupMediaResources();
    };
  }, []);

  const blobToBase64 = (blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (!result) {
          reject(new Error('No se pudo leer el audio grabado.'));
          return;
        }
        resolve(result);
      };
      reader.onerror = () => reject(new Error('Error al procesar el archivo de audio.'));
      reader.readAsDataURL(blob);
    });
  };

  const transcribeAudioBlob = async (blob: Blob, mimeType: string) => {
    if (blob.size < 400) {
      setStatus('idle');
      setErrorMsg('El audio fue muy corto. Mantén unos segundos mientras hablas.');
      return;
    }

    setStatus('transcribing');
    setErrorMsg('');

    try {
      const audioBase64 = await blobToBase64(blob);
      const response = await fetch('/api/transcribe-audio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType: mimeType || blob.type || 'audio/webm'
        })
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload?.error || 'No se pudo transcribir el audio.');
      }

      const transcribedText = typeof payload?.text === 'string' ? payload.text.trim() : '';
      if (!transcribedText) {
        throw new Error('No se detectó texto en la grabación. Intenta hablar más cerca del micrófono.');
      }

      onTranscript(transcribedText);
      setSuccessMsg('Audio transcrito al comentario');
      setTimeout(() => {
        setSuccessMsg((prev) => (prev === 'Audio transcrito al comentario' ? '' : prev));
      }, 3000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al transcribir el audio.');
    } finally {
      setStatus('idle');
    }
  };

  const handleStartRecording = async () => {
    if (disabled || status !== 'idle') return;
    setErrorMsg('');
    setSuccessMsg('');
    isCancelledRef.current = false;

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Este navegador no soporta grabación de audio con micrófono.');
      return;
    }

    if (typeof MediaRecorder === 'undefined') {
      setErrorMsg('Tu navegador no permite grabar notas de voz.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const preferredMime = getPreferredAudioMimeType();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const capturedChunks = [...chunksRef.current];
        const recordedMime = recorder.mimeType || preferredMime || 'audio/webm';
        chunksRef.current = [];
        cleanupMediaResources();

        if (isCancelledRef.current) {
          setStatus('idle');
          return;
        }

        const audioBlob = new Blob(capturedChunks, { type: recordedMime });
        transcribeAudioBlob(audioBlob, recordedMime);
      };

      recorder.onerror = () => {
        cleanupMediaResources();
        setStatus('idle');
        setErrorMsg('Ocurrió un problema durante la grabación.');
      };

      // Live level meter (optional visual feedback)
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          const updateMeter = () => {
            if (!audioCtxRef.current) return;
            analyser.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
            const avg = sum / dataArray.length;
            setAudioLevel(Math.min(100, Math.round((avg / 90) * 100)));
            levelRafRef.current = window.requestAnimationFrame(updateMeter);
          };
          levelRafRef.current = window.requestAnimationFrame(updateMeter);
        }
      } catch {}

      setElapsedSeconds(0);
      setStatus('recording');
      recorder.start(250);

      timerRef.current = window.setInterval(() => {
        setElapsedSeconds((prev) => {
          const next = prev + 1;
          // Auto-stop at 3 minutes (180s) to keep payloads safe
          if (next >= 180 && mediaRecorderRef.current?.state === 'recording') {
            mediaRecorderRef.current.stop();
          }
          return next;
        });
      }, 1000);
    } catch (err: any) {
      cleanupMediaResources();
      setStatus('idle');
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setErrorMsg('Permiso de micrófono denegado. Habilita el micrófono para dictar por voz.');
      } else if (err?.name === 'NotFoundError') {
        setErrorMsg('No se encontró micrófono conectado en este dispositivo.');
      } else {
        setErrorMsg(err?.message || 'No se pudo iniciar el micrófono.');
      }
    }
  };

  const handleStopAndTranscribe = () => {
    if (status !== 'recording' || !mediaRecorderRef.current) return;
    isCancelledRef.current = false;
    try {
      if (mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      cleanupMediaResources();
      setStatus('idle');
    }
  };

  const handleCancelRecording = () => {
    isCancelledRef.current = true;
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      } else {
        cleanupMediaResources();
        setStatus('idle');
      }
    } catch {
      cleanupMediaResources();
      setStatus('idle');
    }
  };

  const idleButtonColors =
    variant === 'emerald'
      ? 'bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-800 dark:text-emerald-200 border-emerald-500/50'
      : 'bg-indigo-600/15 hover:bg-indigo-600/25 text-indigo-800 dark:text-indigo-200 border-indigo-500/50';

  return (
    <div className="space-y-1.5" onClick={(e) => e.stopPropagation()}>
      {status === 'idle' && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={handleStartRecording}
            className={`inline-flex items-center justify-center gap-2 rounded-xl border-2 font-black transition-all cursor-pointer active:scale-95 disabled:opacity-50 shadow-xs ${
              compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-xs sm:text-sm'
            } ${idleButtonColors}`}
            title="Grabar nota de voz y transcribir automáticamente al comentario (ideal si tienes las manos sucias)"
          >
            <Mic className="w-4 h-4 shrink-0" />
            <span>{label}</span>
          </button>

          {successMsg && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/70 px-2.5 py-1 rounded-lg border border-emerald-300 dark:border-emerald-700 animate-fadeIn">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{successMsg}</span>
            </span>
          )}
        </div>
      )}

      {status === 'recording' && (
        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-rose-500/15 dark:bg-rose-950/50 border-2 border-rose-500/60 shadow-sm animate-fadeIn">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="relative flex h-3 w-3 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-80"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-600"></span>
            </span>
            <div className="min-w-0">
              <div className="text-xs font-black text-rose-700 dark:text-rose-200 flex items-center gap-1.5">
                <span>Grabando audio...</span>
                <span className="font-mono bg-rose-600 text-white px-1.5 py-0.5 rounded text-[10px]">
                  {formatRecordingDuration(elapsedSeconds)}
                </span>
              </div>
              {/* Live level visualizer */}
              <div className="w-28 sm:w-36 h-1.5 bg-rose-200 dark:bg-rose-900/80 rounded-full overflow-hidden mt-1">
                <div
                  className="h-full bg-rose-600 dark:bg-rose-400 transition-all duration-75 rounded-full"
                  style={{ width: `${Math.max(12, audioLevel)}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleStopAndTranscribe}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-95 text-white text-xs font-black shadow-md transition-all cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Detener y Transcribir</span>
            </button>
            <button
              type="button"
              onClick={handleCancelRecording}
              className="p-2 rounded-xl bg-white/80 dark:bg-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-600 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700 transition-colors cursor-pointer"
              title="Cancelar grabación"
              aria-label="Cancelar grabación"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {status === 'transcribing' && (
        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/15 dark:bg-amber-950/40 border border-amber-500/50 text-amber-800 dark:text-amber-200 text-xs font-black">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>Transcribiendo audio a texto...</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-[11px] font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            className="p-0.5 text-rose-500 hover:text-rose-700 dark:hover:text-rose-200 cursor-pointer"
            aria-label="Cerrar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
