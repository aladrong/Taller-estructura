import React, { useEffect, useState } from 'react';
import { X, QrCode, Printer, Download, Check, Copy, Package, Boxes } from 'lucide-react';
import { Part } from '../types';
import {
  encodePartQrPayload,
  generatePartQrDataUrl,
  downloadPartQrLabelPng,
  printPartQrLabels
} from '../utils/partQr';

interface PartQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Single part to inspect/print */
  part?: Part | null;
  /** Or multiple parts to view/print as an etiqueta sheet */
  partsBatch?: Part[];
}

export const PartQrModal: React.FC<PartQrModalProps> = ({
  isOpen,
  onClose,
  part,
  partsBatch
}) => {
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const targetParts: Part[] = part
    ? [part]
    : Array.isArray(partsBatch)
    ? partsBatch
    : [];

  const isBatchMode = !part && targetParts.length > 0;

  useEffect(() => {
    if (!isOpen || targetParts.length === 0) return;

    let cancelled = false;
    setIsLoading(true);

    if (isBatchMode) {
      setSelectedIds(new Set(targetParts.map((p) => p.id)));
    }

    const generateAll = async () => {
      const result: Record<string, string> = {};
      for (const p of targetParts) {
        try {
          result[p.id] = await generatePartQrDataUrl(p, isBatchMode ? 180 : 300);
        } catch (err) {
          console.error('Error generating QR for part', p.code, err);
        }
      }
      if (!cancelled) {
        setQrMap(result);
        setIsLoading(false);
      }
    };

    generateAll();
    return () => {
      cancelled = true;
    };
  }, [isOpen, part?.id, part?.code, partsBatch]);

  if (!isOpen || targetParts.length === 0) return null;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === targetParts.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(targetParts.map((p) => p.id)));
    }
  };

  const partsToPrint = isBatchMode
    ? targetParts.filter((p) => selectedIds.has(p.id))
    : targetParts;

  const handlePrint = async () => {
    if (partsToPrint.length === 0) return;
    setIsPrinting(true);
    try {
      await printPartQrLabels(partsToPrint);
    } finally {
      setTimeout(() => setIsPrinting(false), 600);
    }
  };

  const handleDownloadSingle = async (target: Part) => {
    setIsDownloading(true);
    try {
      await downloadPartQrLabelPng(target);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleCopyPayload = async (target: Part) => {
    try {
      await navigator.clipboard.writeText(encodePartQrPayload(target));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div
      id="part-qr-modal-backdrop"
      className="fixed inset-0 z-[70] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className={`relative w-full ${
          isBatchMode ? 'max-w-5xl' : 'max-w-md'
        } bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-slate-900/95 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-white truncate">
                {isBatchMode
                  ? `Etiquetas QR del Catálogo (${targetParts.length})`
                  : `Código QR — ${part?.code}`}
              </h3>
              <p className="text-xs text-slate-400 truncate">
                {isBatchMode
                  ? 'Selecciona las piezas para imprimir etiquetas QR de estantería'
                  : 'Escanea este código desde la cámara al agregar piezas a una OT'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            title="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {!isBatchMode && part ? (
          <div className="p-5 sm:p-6 flex flex-col items-center gap-4 overflow-y-auto">
            {/* Printable Sticker Card Preview */}
            <div className="w-full max-w-[300px] bg-white rounded-2xl p-4 shadow-xl border-2 border-dashed border-slate-300 text-center">
              <div className="bg-slate-900 text-amber-400 font-mono font-black text-base tracking-wider py-1.5 px-3 rounded-lg mb-3">
                {(part.code || 'SIN-CLAVE').toUpperCase()}
              </div>

              <div className="w-[220px] h-[220px] mx-auto flex items-center justify-center bg-white rounded-lg">
                {isLoading || !qrMap[part.id] ? (
                  <div className="w-10 h-10 border-4 border-amber-500 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <img
                    src={qrMap[part.id]}
                    alt={`Código QR de ${part.code}`}
                    className="w-full h-full object-contain"
                  />
                )}
              </div>

              <h4 className="text-slate-900 font-extrabold text-sm mt-3 leading-snug break-words">
                {part.name}
              </h4>
              <p className="text-slate-600 text-xs font-semibold mt-1">
                {part.category || 'General'} • {part.unit || 'pza'}
              </p>
              <p className="text-[10px] text-slate-400 font-mono mt-2 pt-2 border-t border-slate-200">
                Stock actual: {part.stock ?? 0} {part.unit || 'pza'}
              </p>
            </div>

            {/* Technical QR Payload Copy Strip */}
            <div className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-800/80 border border-slate-700/70 text-xs">
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">
                  Identificador codificado
                </span>
                <span className="font-mono text-amber-300 text-[11px] truncate block">
                  {encodePartQrPayload(part)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleCopyPayload(part)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                title="Copiar código QR"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copiado' : 'Copiar'}</span>
              </button>
            </div>

            {/* Action Buttons */}
            <div className="w-full grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={isDownloading || isLoading}
                onClick={() => handleDownloadSingle(part)}
                className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Download className="w-4 h-4 text-amber-400" />
                <span>{isDownloading ? 'Generando...' : 'Descargar PNG'}</span>
              </button>
              <button
                type="button"
                disabled={isPrinting || isLoading}
                onClick={handlePrint}
                className="py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-md transition-all active:scale-95 cursor-pointer disabled:opacity-50"
              >
                <Printer className="w-4 h-4" />
                <span>{isPrinting ? 'Abriendo...' : 'Imprimir Etiqueta'}</span>
              </button>
            </div>
          </div>
        ) : (
          /* BATCH QR GALLERY */
          <>
            <div className="px-5 py-3 bg-slate-800/60 border-b border-slate-800 flex items-center justify-between flex-wrap gap-2 text-xs">
              <div className="flex items-center gap-2 text-slate-300">
                <Boxes className="w-4 h-4 text-amber-400" />
                <span>
                  Seleccionadas:{' '}
                  <strong className="text-white font-mono">
                    {selectedIds.size} / {targetParts.length}
                  </strong>{' '}
                  etiquetas
                </span>
              </div>
              <button
                type="button"
                onClick={toggleSelectAll}
                className="px-3 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 font-bold text-xs cursor-pointer"
              >
                {selectedIds.size === targetParts.length ? 'Deseleccionar todas' : 'Seleccionar todas'}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {isLoading ? (
                <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
                  <div className="w-10 h-10 border-4 border-amber-500 border-t-transparent rounded-full animate-spin" />
                  <p className="text-xs font-medium">Generando códigos QR para {targetParts.length} piezas...</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {targetParts.map((p) => {
                    const isSelected = selectedIds.has(p.id);
                    return (
                      <div
                        key={p.id}
                        onClick={() => toggleSelect(p.id)}
                        className={`p-3 rounded-xl border transition-all cursor-pointer flex flex-col items-center text-center relative ${
                          isSelected
                            ? 'bg-white border-amber-500 ring-2 ring-amber-500/40 shadow-md'
                            : 'bg-slate-800/70 border-slate-700 opacity-55 hover:opacity-80'
                        }`}
                      >
                        <div
                          className={`absolute top-2 right-2 w-5 h-5 rounded-md flex items-center justify-center border text-[10px] font-bold ${
                            isSelected
                              ? 'bg-amber-500 border-amber-600 text-slate-950'
                              : 'bg-slate-900 border-slate-600 text-slate-400'
                          }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5" />}
                        </div>

                        <span className="w-full font-mono text-[11px] font-black px-2 py-1 rounded bg-slate-900 text-amber-400 truncate">
                          {p.code}
                        </span>

                        {qrMap[p.id] ? (
                          <img
                            src={qrMap[p.id]}
                            alt={`QR ${p.code}`}
                            className="w-28 h-28 object-contain my-2"
                          />
                        ) : (
                          <div className="w-28 h-28 flex items-center justify-center text-slate-400">
                            <Package className="w-8 h-8" />
                          </div>
                        )}

                        <p
                          className={`text-[11px] font-bold line-clamp-2 leading-tight ${
                            isSelected ? 'text-slate-900' : 'text-slate-200'
                          }`}
                        >
                          {p.name}
                        </p>
                        <p className="text-[10px] text-slate-500 mt-1">
                          {p.category || 'General'} • {p.unit || 'pza'}
                        </p>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownloadSingle(p);
                          }}
                          className="mt-2 w-full py-1 px-2 rounded-lg bg-slate-100 hover:bg-amber-100 text-slate-800 border border-slate-300 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                          title="Descargar esta etiqueta como imagen PNG"
                        >
                          <Download className="w-3 h-3" />
                          PNG
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-900 border-t border-slate-800 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Cerrar
              </button>
              <button
                type="button"
                disabled={isPrinting || isLoading || partsToPrint.length === 0}
                onClick={handlePrint}
                className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-2 shadow-md transition-all active:scale-95 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>
                  {isPrinting
                    ? 'Preparando hoja de impresión...'
                    : `Imprimir ${partsToPrint.length} Etiqueta${partsToPrint.length === 1 ? '' : 's'} QR`}
                </span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
