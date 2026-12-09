import React, { useEffect, useRef, useState, useCallback } from 'react';
import jsQR from 'jsqr';
import {
  X,
  Camera,
  QrCode,
  SwitchCamera,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Minus,
  ImageUp,
  RotateCcw,
  Package,
  Keyboard,
  Copy
} from 'lucide-react';
import { Part } from '../types';
import { findPartFromQrPayload } from '../utils/partQr';

export interface ScannedPartStockInfo {
  remainingAvailable: number;
  currentInOrder: number;
  catStock: number;
}

interface PartQrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Parts allowed for the current technician/admin */
  allowedCatalog: Part[];
  /** Optional complete catalog to detect restricted parts with a clear message */
  fullCatalog?: Part[];
  /** Computes live available stock for a part considering current order draft */
  getPartStockInfo: (part: Part) => ScannedPartStockInfo;
  /** Called when technician confirms part + quantity */
  onConfirmPart: (part: Part, quantity: number) => void;
}

function playScanBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046.5, ctx.currentTime);
    osc.frequency.setValueAtTime(1318.5, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.23);
  } catch {
    // Audio optional
  }
}

export const PartQrScannerModal: React.FC<PartQrScannerModalProps> = ({
  isOpen,
  onClose,
  allowedCatalog,
  fullCatalog,
  getPartStockInfo,
  onConfirmPart
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraState, setCameraState] = useState<'starting' | 'active' | 'error'>('starting');
  const [cameraError, setCameraError] = useState<string>('');
  const [scanFeedback, setScanFeedback] = useState<{ type: 'error' | 'info'; text: string } | null>(null);

  // Matched part + quantity selection state
  const [matchedPart, setMatchedPart] = useState<Part | null>(null);
  const [selectedQty, setSelectedQty] = useState<number>(1);
  const [lastAddedNotice, setLastAddedNotice] = useState<string>('');
  const [duplicateRedirectInfo, setDuplicateRedirectInfo] = useState<{
    duplicateCode: string;
    duplicateName: string;
    activeCode: string;
  } | null>(null);

  // Quick manual code lookup fallback inside scanner
  const [showManualLookup, setShowManualLookup] = useState(false);
  const [manualCodeInput, setManualCodeInput] = useState('');

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleDecodedRawText = useCallback(
    (rawText: string) => {
      if (!rawText || matchedPart) return;

      const foundAllowed = findPartFromQrPayload(rawText, allowedCatalog);
      if (foundAllowed) {
        if (foundAllowed.isDuplicateCode) {
          const linkedActive = allowedCatalog.find(
            (p) =>
              !p.isDuplicateCode &&
              ((foundAllowed.primaryPartId && p.id === foundAllowed.primaryPartId) ||
                (foundAllowed.primaryPartCode &&
                  p.code.trim().toUpperCase() === foundAllowed.primaryPartCode.trim().toUpperCase()))
          );

          if (linkedActive) {
            playScanBeep();
            if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
              try {
                navigator.vibrate(70);
              } catch {
                // ignore
              }
            }
            setScanFeedback(null);
            setDuplicateRedirectInfo({
              duplicateCode: foundAllowed.code,
              duplicateName: foundAllowed.name,
              activeCode: linkedActive.code
            });
            setMatchedPart(linkedActive);
            const info = getPartStockInfo(linkedActive);
            setSelectedQty(info.remainingAvailable > 0 ? 1 : 0);
            return;
          }

          setScanFeedback({
            type: 'info',
            text: `El código [${foundAllowed.code}] "${foundAllowed.name}" está marcado como CÓDIGO DUPLICADO / NO USADO${
              foundAllowed.primaryPartCode
                ? ` (debe usarse el código activo [${foundAllowed.primaryPartCode}])`
                : ''
            }. Escanea o selecciona el código activo correspondiente.`
          });
          return;
        }

        playScanBeep();
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate(70);
          } catch {
            // ignore
          }
        }
        setScanFeedback(null);
        setDuplicateRedirectInfo(null);
        setMatchedPart(foundAllowed);
        const info = getPartStockInfo(foundAllowed);
        setSelectedQty(info.remainingAvailable > 0 ? 1 : 0);
        return;
      }

      // Check if it exists in full catalog (e.g. Industrial restriction)
      if (fullCatalog && fullCatalog.length > 0) {
        const foundAny = findPartFromQrPayload(rawText, fullCatalog);
        if (foundAny) {
          setScanFeedback({
            type: 'error',
            text: `La pieza [${foundAny.code}] "${foundAny.name}" pertenece a la categoría ${foundAny.category || 'restringida'} y no está habilitada para este usuario.`
          });
          return;
        }
      }

      setScanFeedback({
        type: 'error',
        text: `QR leído ("${rawText.slice(0, 48)}"), pero no coincide con ninguna pieza del catálogo interno.`
      });
    },
    [allowedCatalog, fullCatalog, getPartStockInfo, matchedPart]
  );

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraState('starting');
    setCameraError('');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraState('error');
      setCameraError(
        'Este navegador o dispositivo no soporta acceso directo a la cámara. Puedes subir una foto del QR o escribir la clave abajo.'
      );
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 }
          },
          audio: false
        });
      } catch {
        // Fallback to any available video camera
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false
        });
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraState('active');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setCameraState('error');
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('notallowed')) {
        setCameraError(
          'Permiso de cámara denegado. Habilita el acceso a la cámara en tu navegador o usa el botón "Subir foto del QR".'
        );
      } else {
        setCameraError(
          'No se pudo abrir la cámara en este dispositivo. Puedes subir una foto del código QR o buscar por clave.'
        );
      }
    }
  }, [facingMode, stopCamera]);

  // Start / stop camera with modal lifecycle
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setMatchedPart(null);
      setScanFeedback(null);
      setDuplicateRedirectInfo(null);
      setLastAddedNotice('');
      setShowManualLookup(false);
      setManualCodeInput('');
      return;
    }

    startCamera();
    return () => {
      stopCamera();
    };
  }, [isOpen, startCamera, stopCamera]);

  // Frame decoding loop while camera is active and no part is currently awaiting confirmation
  useEffect(() => {
    if (!isOpen || cameraState !== 'active' || matchedPart) {
      if (scanTimerRef.current !== null) {
        window.clearInterval(scanTimerRef.current);
        scanTimerRef.current = null;
      }
      return;
    }

    const BarcodeDetectorCtor = (
      window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (src: HTMLVideoElement | HTMLCanvasElement) => Promise<Array<{ rawValue?: string }>>;
        };
      }
    ).BarcodeDetector;
    const nativeDetector = BarcodeDetectorCtor
      ? (() => {
          try {
            return new BarcodeDetectorCtor({ formats: ['qr_code'] });
          } catch {
            return null;
          }
        })()
      : null;

    let busy = false;
    scanTimerRef.current = window.setInterval(async () => {
      if (busy) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2 || video.videoWidth === 0) return;

      busy = true;
      try {
        // 1. Try native BarcodeDetector first when supported
        if (nativeDetector) {
          try {
            const barcodes = await nativeDetector.detect(video);
            if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
              handleDecodedRawText(barcodes[0].rawValue);
              busy = false;
              return;
            }
          } catch {
            // Fall back to jsQR
          }
        }

        // 2. Universal jsQR fallback (works on iOS Safari, Firefox, Android, Desktop)
        const targetW = Math.min(video.videoWidth, 640);
        const scale = targetW / video.videoWidth;
        const targetH = Math.round(video.videoHeight * scale);
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, targetW, targetH);
          const imageData = ctx.getImageData(0, 0, targetW, targetH);
          const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'attemptBoth'
          });
          if (code && code.data) {
            handleDecodedRawText(code.data);
          }
        }
      } finally {
        busy = false;
      }
    }, 150);

    return () => {
      if (scanTimerRef.current !== null) {
        window.clearInterval(scanTimerRef.current);
        scanTimerRef.current = null;
      }
    };
  }, [isOpen, cameraState, matchedPart, handleDecodedRawText]);

  // Upload photo of QR fallback
  const handleQrImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 900;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
          inversionAttempts: 'attemptBoth'
        });
        if (decoded && decoded.data) {
          handleDecodedRawText(decoded.data);
        } else {
          setScanFeedback({
            type: 'error',
            text: 'No se detectó ningún código QR legible en la imagen seleccionada. Intenta acercar más la cámara.'
          });
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleManualCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCodeInput.trim()) return;
    handleDecodedRawText(manualCodeInput.trim());
    setManualCodeInput('');
  };

  if (!isOpen) return null;

  const stockInfo = matchedPart ? getPartStockInfo(matchedPart) : null;
  const maxAddable = stockInfo ? stockInfo.remainingAvailable : 0;
  const canConfirm = Boolean(matchedPart && maxAddable > 0 && selectedQty >= 1 && selectedQty <= maxAddable);

  const handleConfirm = (keepScanning: boolean) => {
    if (!matchedPart || !canConfirm) return;
    onConfirmPart(matchedPart, selectedQty);
    if (keepScanning) {
      setLastAddedNotice(
        `Se agregaron ${selectedQty} ${matchedPart.unit || 'pza'} de [${matchedPart.code}] ${matchedPart.name}`
      );
      setMatchedPart(null);
      setSelectedQty(1);
      setScanFeedback(null);
      setDuplicateRedirectInfo(null);
    } else {
      onClose();
    }
  };

  return (
    <div
      id="part-qr-scanner-modal"
      className="fixed inset-0 z-[75] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[94vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 bg-slate-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
              <Camera className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-white truncate">
                Escanear QR de Pieza
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                Apunta la cámara al código QR de la pieza para seleccionarla automáticamente
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            title="Cerrar escáner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex flex-col gap-3.5">
          {/* Notice of last added item when scanning multiple */}
          {lastAddedNotice && !matchedPart && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="font-semibold">{lastAddedNotice}</span>
            </div>
          )}

          {/* Hidden canvas for jsQR frame processing */}
          <canvas ref={canvasRef} className="hidden" />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleQrImageUpload}
            className="hidden"
          />

          {/* STEP 1: LIVE CAMERA VIEWFINDER */}
          {!matchedPart ? (
            <>
              <div className="relative w-full aspect-[4/3] bg-slate-950 rounded-2xl overflow-hidden border border-slate-700 flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className={`w-full h-full object-cover ${cameraState === 'active' ? 'opacity-100' : 'opacity-0'}`}
                />

                {/* Scanning frame overlay */}
                {cameraState === 'active' && (
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <div className="w-52 h-52 sm:w-56 sm:h-56 relative">
                      <span className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-amber-400 rounded-tl-xl" />
                      <span className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-amber-400 rounded-tr-xl" />
                      <span className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-amber-400 rounded-bl-xl" />
                      <span className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-amber-400 rounded-br-xl" />
                      <div className="absolute inset-x-3 top-1/2 h-0.5 bg-amber-400/90 shadow-[0_0_12px_rgba(251,191,36,0.9)] animate-pulse" />
                    </div>
                    <span className="mt-3 px-3 py-1 rounded-full bg-slate-950/75 text-amber-300 text-[11px] font-bold border border-amber-500/30">
                      Enfoca el código QR dentro del recuadro
                    </span>
                  </div>
                )}

                {cameraState === 'starting' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-slate-300 p-4 text-center">
                    <div className="w-10 h-10 border-4 border-amber-500 border-t-transparent rounded-full animate-spin" />
                    <p className="text-xs font-semibold">Activando cámara...</p>
                  </div>
                )}

                {cameraState === 'error' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-slate-300 p-6 text-center bg-slate-950/95">
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                      <Camera className="w-6 h-6" />
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed max-w-xs">{cameraError}</p>
                    <button
                      type="button"
                      onClick={() => startCamera()}
                      className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reintentar cámara
                    </button>
                  </div>
                )}

                {/* Switch camera button */}
                {cameraState === 'active' && (
                  <button
                    type="button"
                    onClick={() => setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))}
                    className="absolute top-3 right-3 px-2.5 py-1.5 rounded-xl bg-slate-950/75 hover:bg-slate-900 text-white border border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer backdrop-blur-xs"
                    title="Cambiar entre cámara trasera y frontal"
                  >
                    <SwitchCamera className="w-4 h-4 text-amber-400" />
                    <span>Girar cámara</span>
                  </button>
                )}
              </div>

              {/* Feedback if QR didn't match or is an unlinked duplicate code */}
              {scanFeedback && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-2 ${
                    scanFeedback.type === 'info'
                      ? 'bg-violet-500/20 border-violet-400/50 text-violet-100'
                      : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {scanFeedback.type === 'info' ? (
                      <Copy className="w-4 h-4 text-violet-300 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <span>{scanFeedback.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScanFeedback(null)}
                    className={`underline text-[11px] shrink-0 cursor-pointer ${
                      scanFeedback.type === 'info'
                        ? 'text-violet-200 hover:text-white'
                        : 'text-rose-300 hover:text-white'
                    }`}
                  >
                    Limpiar
                  </button>
                </div>
              )}

              {/* Utility Row: Upload QR photo OR Manual Code Entry */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <ImageUp className="w-4 h-4 text-amber-400" />
                  <span>Subir Foto de QR</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowManualLookup((prev) => !prev)}
                  className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Keyboard className="w-4 h-4 text-cyan-400" />
                  <span>Ingresar Clave</span>
                </button>
              </div>

              {showManualLookup && (
                <form onSubmit={handleManualCodeSubmit} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={manualCodeInput}
                    onChange={(e) => setManualCodeInput(e.target.value)}
                    placeholder="Escribe o pega la clave (ej: FLT-ACE-01)..."
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono uppercase focus:outline-none focus:border-amber-500"
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
                  >
                    Buscar
                  </button>
                </form>
              )}
            </>
          ) : (
            /* STEP 2: PART DETECTED — SELECT QUANTITY & CONFIRM */
            <div className="flex flex-col gap-4 animate-in zoom-in-95 duration-150">
              {duplicateRedirectInfo && (
                <div className="p-3 rounded-xl bg-violet-500/20 border border-violet-400/50 text-violet-100 text-xs flex items-start gap-2.5">
                  <Copy className="w-4 h-4 text-violet-300 shrink-0 mt-0.5" />
                  <span>
                    Escaneaste el código duplicado / no usado{' '}
                    <strong className="font-mono text-white">[{duplicateRedirectInfo.duplicateCode}]</strong>. Se
                    seleccionó automáticamente el código activo{' '}
                    <strong className="font-mono text-emerald-300">[{duplicateRedirectInfo.activeCode}]</strong> para
                    descontar del stock correcto.
                  </span>
                </div>
              )}
              <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
                  <QrCode className="w-6 h-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                      Pieza Detectada
                    </span>
                    <span className="font-mono text-xs font-black px-2 py-0.5 rounded bg-slate-900 text-amber-400 border border-amber-500/30">
                      {matchedPart.code}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                      {matchedPart.category || 'General'}
                    </span>
                  </div>
                  <h4 className="text-base font-extrabold text-white mt-1.5 leading-snug">
                    {matchedPart.name}
                  </h4>
                  {matchedPart.description && (
                    <p className="text-xs text-slate-300 mt-1">{matchedPart.description}</p>
                  )}
                </div>
              </div>

              {/* Warehouse Stock Summary */}
              {stockInfo && (
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700/80">
                    <span className="text-[11px] text-slate-400 block">Disponible en bodega</span>
                    <span
                      className={`text-base font-black font-mono mt-0.5 block ${
                        maxAddable <= 0
                          ? 'text-rose-400'
                          : maxAddable <= 3
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {maxAddable} {matchedPart.unit || 'pza'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700/80">
                    <span className="text-[11px] text-slate-400 block">Ya en esta orden</span>
                    <span className="text-base font-black font-mono text-amber-300 mt-0.5 block">
                      {stockInfo.currentInOrder} {matchedPart.unit || 'pza'}
                    </span>
                  </div>
                </div>
              )}

              {/* Quantity Picker */}
              {maxAddable <= 0 ? (
                <div className="p-4 rounded-xl bg-rose-950/50 border border-rose-500/50 text-rose-200 text-xs flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-rose-100">Sin existencias disponibles en bodega interna</p>
                    <p className="mt-1 text-rose-300/90">
                      Esta pieza llegó a 0 en almacén. Si la conseguiste en otra bodega, regístrala en la pestaña{' '}
                      <strong>Otras Piezas (Otra Bodega)</strong>.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-slate-800/70 border border-slate-700 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                      <Package className="w-4 h-4 text-amber-400" />
                      ¿Cuántas unidades vas a agarrar?
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      Quedarán: <strong className="text-white">{Math.max(0, maxAddable - selectedQty)}</strong> {matchedPart.unit || 'pza'}
                    </span>
                  </div>

                  {/* Large Touch-Friendly Stepper */}
                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      disabled={selectedQty <= 1}
                      onClick={() => setSelectedQty((q) => Math.max(1, q - 1))}
                      className="w-12 h-12 rounded-xl bg-slate-900 hover:bg-slate-700 disabled:opacity-40 text-white border border-slate-600 flex items-center justify-center cursor-pointer active:scale-95 transition-all"
                      title="Disminuir cantidad"
                    >
                      <Minus className="w-5 h-5" />
                    </button>

                    <div className="flex flex-col items-center">
                      <input
                        type="number"
                        min={1}
                        max={maxAddable}
                        value={selectedQty}
                        onChange={(e) => {
                          const parsed = parseInt(e.target.value, 10);
                          if (Number.isNaN(parsed)) {
                            setSelectedQty(1);
                          } else {
                            setSelectedQty(Math.min(maxAddable, Math.max(1, parsed)));
                          }
                        }}
                        className="w-24 text-center bg-slate-950 border-2 border-amber-500/60 rounded-xl py-2 text-2xl font-black font-mono text-white focus:outline-none focus:border-amber-400"
                      />
                      <span className="text-[10px] font-semibold text-slate-400 mt-1">
                        {matchedPart.unit || 'pza'}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={selectedQty >= maxAddable}
                      onClick={() => setSelectedQty((q) => Math.min(maxAddable, q + 1))}
                      className="w-12 h-12 rounded-xl bg-slate-900 hover:bg-slate-700 disabled:opacity-40 text-white border border-slate-600 flex items-center justify-center cursor-pointer active:scale-95 transition-all"
                      title="Aumentar cantidad"
                    >
                      <Plus className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Quick Quantity Presets */}
                  <div className="flex items-center justify-center gap-2 flex-wrap">
                    {[1, 2, 3, 5, 10].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        disabled={preset > maxAddable}
                        onClick={() => setSelectedQty(preset)}
                        className={`px-3 py-1 rounded-lg text-xs font-bold font-mono transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                          selectedQty === preset
                            ? 'bg-amber-500 text-slate-950 shadow-sm'
                            : 'bg-slate-900 text-slate-300 border border-slate-700 hover:border-amber-500/50'
                        }`}
                      >
                        x{preset}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Confirm / Rescan Actions */}
              <div className="flex flex-col gap-2">
                {canConfirm && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      id="qr-confirm-and-continue-btn"
                      onClick={() => handleConfirm(true)}
                      className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-95"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Agregar y Escanear Otra</span>
                    </button>
                    <button
                      type="button"
                      id="qr-confirm-and-close-btn"
                      onClick={() => handleConfirm(false)}
                      className="py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer transition-all active:scale-95"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Agregar ({selectedQty}) y Listo</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMatchedPart(null);
                    setScanFeedback(null);
                    setDuplicateRedirectInfo(null);
                  }}
                  className="w-full py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Escanear otro código QR
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
