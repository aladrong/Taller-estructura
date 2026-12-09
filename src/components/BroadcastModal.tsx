import React, { useState } from 'react';
import { X, Megaphone, AlertTriangle, Info, Bell, Volume2, VolumeX, Sparkles, Trash2, Radio } from 'lucide-react';
import { BroadcastMessage } from '../types';
import { speakBroadcastMessage, stopSpeaking } from '../services/speech';

interface BroadcastModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSendBroadcast: (message: string, type: 'info' | 'warning' | 'urgent', durationSeconds: number) => Promise<void>;
  activeBroadcast?: BroadcastMessage | null;
  onClearBroadcast?: () => Promise<void>;
}

export const BroadcastModal: React.FC<BroadcastModalProps> = ({
  isOpen,
  onClose,
  onSendBroadcast,
  activeBroadcast,
  onClearBroadcast
}) => {
  const [message, setMessage] = useState('');
  const [type, setType] = useState<'info' | 'warning' | 'urgent'>('urgent');
  const [duration, setDuration] = useState(300); // 5 minutos por defecto
  const [isSending, setIsSending] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [isPlayingVoice, setIsPlayingVoice] = useState(false);

  if (!isOpen) return null;

  const handleTestVoice = () => {
    if (isPlayingVoice) {
      stopSpeaking();
      setIsPlayingVoice(false);
      return;
    }
    const textToSpeak = message.trim() || '¡Atención equipo! Este es un anuncio de prueba en vivo para las pantallas TV.';
    speakBroadcastMessage(textToSpeak, {
      onStart: () => setIsPlayingVoice(true),
      onEnd: () => setIsPlayingVoice(false),
      onError: () => setIsPlayingVoice(false)
    });
  };

  const handleClose = () => {
    stopSpeaking();
    setIsPlayingVoice(false);
    onClose();
  };

  const handleClear = async () => {
    if (!onClearBroadcast) return;
    setIsClearing(true);
    await onClearBroadcast();
    setIsClearing(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;

    stopSpeaking();
    setIsPlayingVoice(false);
    setIsSending(true);
    await onSendBroadcast(message.trim(), type, duration);
    setIsSending(false);
    setMessage('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden p-5">
        
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-zinc-800 mb-4">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-amber-500/10 text-amber-500 rounded-xl">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Anuncio en Vivo para TV Dashboard
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Se transmite en tiempo real a todas las pantallas TV conectadas
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Currently Active Broadcast Card */}
        {activeBroadcast && (
          <div className="mb-4 p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 rounded-xl text-xs space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-amber-800 dark:text-amber-300 font-bold">
                <Radio className="w-4 h-4 text-amber-600 animate-pulse" />
                <span>Transmitiéndose actualmente en las pantallas TV</span>
              </div>
              {onClearBroadcast && (
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={isClearing}
                  className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold flex items-center gap-1 text-[11px] transition-all cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{isClearing ? 'Retirando...' : 'Retirar Anuncio'}</span>
                </button>
              )}
            </div>
            <p className="font-semibold text-slate-800 dark:text-zinc-100 bg-white/70 dark:bg-black/30 p-2 rounded-lg border border-amber-200/50 dark:border-amber-800/40">
              "{activeBroadcast.message}"
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block font-semibold text-slate-700 dark:text-slate-300">
                Nuevo Mensaje del Anuncio
              </label>
              <button
                type="button"
                onClick={handleTestVoice}
                className="flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 hover:underline font-bold cursor-pointer"
              >
                {isPlayingVoice ? <VolumeX className="w-3.5 h-3.5 text-rose-500" /> : <Volume2 className="w-3.5 h-3.5 text-amber-500" />}
                <span>{isPlayingVoice ? 'Detener voz' : 'Escuchar prueba de voz'}</span>
              </button>
            </div>
            <textarea
              rows={3}
              required
              placeholder="Ej: ¡Atención equipo! Mantenimiento de emergencia en área A en 10 minutos."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-slate-900 dark:text-white focus:outline-hidden focus:border-amber-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Tipo de Alerta
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as any)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-slate-900 dark:text-white"
              >
                <option value="urgent">Urgente (Rojo)</option>
                <option value="warning">Advertencia (Ámbar)</option>
                <option value="info">Información (Azul)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Duración en Pantalla
              </label>
              <select
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-slate-900 dark:text-white font-medium"
              >
                <option value={30}>30 Segundos</option>
                <option value={60}>1 Minuto</option>
                <option value={120}>2 Minutos</option>
                <option value={300}>5 Minutos (Recomendado)</option>
                <option value={900}>15 Minutos</option>
                <option value={1800}>30 Minutos</option>
                <option value={3600}>1 Hora</option>
                <option value={0}>Permanente (Hasta que se retire)</option>
              </select>
            </div>
          </div>

          {/* Voice Feature Indicator */}
          <div className="bg-amber-500/10 dark:bg-amber-500/5 border border-amber-500/20 rounded-xl p-2.5 flex items-center gap-2.5 text-[11px] text-amber-700 dark:text-amber-300">
            <Volume2 className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              <strong>Lectura de voz activa:</strong> La pantalla TV reproducirá una campanilla y leerá el mensaje con voz sintetizada automáticamente.
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-medium cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSending || !message.trim()}
              className="px-5 py-2 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white font-bold rounded-xl shadow-md transition-all active:scale-95 cursor-pointer flex items-center gap-1.5"
            >
              <Megaphone className="w-3.5 h-3.5" />
              <span>{isSending ? 'Transmitiendo...' : 'Transmitir a Pantallas TV'}</span>
            </button>
          </div>
        </form>

      </div>
    </div>
  );
};

