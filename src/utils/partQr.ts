import QRCode from 'qrcode';
import { Part } from '../types';

export const PART_QR_PREFIX = 'TALLER-PART:';

/**
 * Generates the canonical QR payload string for a warehouse part.
 * Format: TALLER-PART:<CODE>|<PART_ID>
 */
export function encodePartQrPayload(part: Pick<Part, 'id' | 'code'>): string {
  const cleanCode = (part.code || '').trim().toUpperCase();
  const cleanId = (part.id || '').trim();
  return `${PART_QR_PREFIX}${cleanCode}|${cleanId}`;
}

export interface ParsedPartQr {
  code?: string;
  id?: string;
  rawText: string;
}

/**
 * Parses a scanned QR string into part code / ID candidates.
 * Supports:
 * 1. Canonical format: TALLER-PART:FLT-01|part-123
 * 2. JSON format: {"code":"FLT-01","id":"part-123"}
 * 3. URL with query params: ?partCode=FLT-01 or ?code=FLT-01 or ?partId=...
 * 4. Plain product code text: FLT-01
 */
export function parsePartQrPayload(raw: string): ParsedPartQr {
  const rawText = (raw || '').trim();
  if (!rawText) return { rawText: '' };

  if (rawText.toUpperCase().startsWith(PART_QR_PREFIX)) {
    const body = rawText.slice(PART_QR_PREFIX.length).trim();
    const [codePart, idPart] = body.split('|');
    return {
      code: codePart ? codePart.trim().toUpperCase() : undefined,
      id: idPart ? idPart.trim() : undefined,
      rawText
    };
  }

  if (rawText.startsWith('{') && rawText.endsWith('}')) {
    try {
      const parsed = JSON.parse(rawText);
      const code = typeof parsed.code === 'string' ? parsed.code.trim().toUpperCase() : undefined;
      const id = typeof parsed.id === 'string'
        ? parsed.id.trim()
        : typeof parsed.partId === 'string'
        ? parsed.partId.trim()
        : undefined;
      if (code || id) {
        return { code, id, rawText };
      }
    } catch {
      // Fall through to plain text
    }
  }

  if (rawText.includes('://') || rawText.includes('?')) {
    try {
      const url = new URL(rawText.includes('://') ? rawText : `https://local.app/${rawText}`);
      const codeParam = url.searchParams.get('partCode') || url.searchParams.get('code');
      const idParam = url.searchParams.get('partId') || url.searchParams.get('id');
      if (codeParam || idParam) {
        return {
          code: codeParam ? codeParam.trim().toUpperCase() : undefined,
          id: idParam ? idParam.trim() : undefined,
          rawText
        };
      }
    } catch {
      // Fall through
    }
  }

  return {
    code: rawText.toUpperCase(),
    rawText
  };
}

/**
 * Finds the matching part in a catalog given any QR text.
 */
export function findPartFromQrPayload(raw: string, catalog: Part[]): Part | null {
  const parsed = parsePartQrPayload(raw);
  if (!parsed.code && !parsed.id && !parsed.rawText) return null;

  // 1. Exact ID match
  if (parsed.id) {
    const byId = catalog.find((p) => p.id === parsed.id);
    if (byId) return byId;
  }

  // 2. Exact normalized code match
  if (parsed.code) {
    const targetCode = parsed.code.trim().toUpperCase();
    const byExactCode = catalog.find((p) => (p.code || '').trim().toUpperCase() === targetCode);
    if (byExactCode) return byExactCode;

    // Strip punctuation/spaces fallback (e.g. FLT01 vs FLT-01)
    const strippedTarget = targetCode.replace(/[^A-Z0-9]/g, '');
    if (strippedTarget.length >= 2) {
      const byNormalizedCode = catalog.find(
        (p) => (p.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '') === strippedTarget
      );
      if (byNormalizedCode) return byNormalizedCode;
    }
  }

  // 3. Fallback: match exact raw text against part ID or exact name
  const rawUpper = parsed.rawText.trim().toUpperCase();
  return (
    catalog.find(
      (p) => p.id.toUpperCase() === rawUpper || (p.name || '').trim().toUpperCase() === rawUpper
    ) || null
  );
}

/**
 * Generates an offline high-contrast PNG data URL for a part QR code.
 */
export async function generatePartQrDataUrl(
  part: Pick<Part, 'id' | 'code'>,
  width = 280
): Promise<string> {
  const payload = encodePartQrPayload(part);
  return QRCode.toDataURL(payload, {
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff'
    }
  });
}

/**
 * Downloads a single part's QR sticker as a crisp PNG image (includes code & part name).
 */
export async function downloadPartQrLabelPng(part: Part): Promise<void> {
  const qrDataUrl = await generatePartQrDataUrl(part, 360);
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('No se pudo renderizar la imagen QR'));
    img.src = qrDataUrl;
  });

  const canvas = document.createElement('canvas');
  const width = 440;
  const height = 560;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // White sticker card background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Outer dashed cut border
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  // Header band
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(20, 20, width - 40, 56);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'center';
  ctx.fillText((part.code || 'SIN-CLAVE').toUpperCase(), width / 2, 56);

  // QR Image
  ctx.drawImage(img, (width - 320) / 2, 92, 320, 320);

  // Part name (wrapped up to 2 lines)
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 19px sans-serif';
  const words = (part.name || '').split(/\s+/);
  const lines: string[] = [];
  let currentLine = '';
  for (const w of words) {
    const test = currentLine ? `${currentLine} ${w}` : w;
    if (ctx.measureText(test).width > width - 64 && currentLine) {
      lines.push(currentLine);
      currentLine = w;
    } else {
      currentLine = test;
    }
  }
  if (currentLine) lines.push(currentLine);

  const visibleLines = lines.slice(0, 2);
  visibleLines.forEach((line, idx) => {
    const text = idx === 1 && lines.length > 2 ? `${line.slice(0, 28)}...` : line;
    ctx.fillText(text, width / 2, 444 + idx * 24);
  });

  // Category & Unit footer
  ctx.fillStyle = '#475569';
  ctx.font = '600 14px sans-serif';
  ctx.fillText(
    `${part.category || 'General'}  •  Unidad: ${part.unit || 'pza'}`,
    width / 2,
    512
  );

  ctx.fillStyle = '#94a3b8';
  ctx.font = '11px monospace';
  ctx.fillText('Bodega Interna • Escanear para usar en OT', width / 2, 536);

  const link = document.createElement('a');
  const safeCode = (part.code || part.id).replace(/[^a-zA-Z0-9_-]/g, '_');
  link.download = `QR_${safeCode}.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Prints one or multiple part QR labels via a hidden iframe (popup-safe inside iframes).
 */
export async function printPartQrLabels(partsToPrint: Part[]): Promise<void> {
  if (!partsToPrint || partsToPrint.length === 0) return;

  const entries = await Promise.all(
    partsToPrint.map(async (part) => ({
      part,
      qrDataUrl: await generatePartQrDataUrl(part, 240)
    }))
  );

  const cardsHtml = entries
    .map(
      ({ part, qrDataUrl }) => `
      <div class="label-card">
        <div class="label-code">${escapeHtml((part.code || 'SIN-CLAVE').toUpperCase())}</div>
        <img class="label-qr" src="${qrDataUrl}" alt="QR ${escapeHtml(part.code)}" />
        <div class="label-name">${escapeHtml(part.name)}</div>
        <div class="label-meta">${escapeHtml(part.category || 'General')} &bull; ${escapeHtml(part.unit || 'pza')}</div>
      </div>`
    )
    .join('');

  const html = `<!doctype html>
  <html lang="es">
    <head>
      <meta charset="utf-8" />
      <title>Etiquetas QR de Piezas</title>
      <style>
        @page { size: letter portrait; margin: 10mm; }
        * { box-sizing: border-box; }
        body {
          font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
          margin: 0;
          padding: 8px;
          color: #0f172a;
          background: #fff;
        }
        .sheet-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 2px solid #0f172a;
          padding-bottom: 6px;
          margin-bottom: 12px;
          font-size: 12px;
        }
        .sheet-header h1 { margin: 0; font-size: 15px; }
        .grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 10px;
        }
        .label-card {
          border: 1.5px dashed #64748b;
          border-radius: 10px;
          padding: 10px 8px;
          text-align: center;
          page-break-inside: avoid;
          break-inside: avoid;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: space-between;
        }
        .label-code {
          background: #0f172a;
          color: #fbbf24;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-weight: 900;
          font-size: 13px;
          letter-spacing: 0.5px;
          padding: 4px 10px;
          border-radius: 6px;
          width: 100%;
          margin-bottom: 6px;
        }
        .label-qr {
          width: 132px;
          height: 132px;
          display: block;
          margin: 2px auto 6px;
        }
        .label-name {
          font-size: 11px;
          font-weight: 700;
          line-height: 1.25;
          max-height: 28px;
          overflow: hidden;
          margin-bottom: 4px;
        }
        .label-meta {
          font-size: 9px;
          color: #475569;
          font-weight: 600;
        }
      </style>
    </head>
    <body>
      <div class="sheet-header">
        <h1>Etiquetas QR &mdash; Bodega Interna de Piezas</h1>
        <span>Total: ${entries.length} ${entries.length === 1 ? 'etiqueta' : 'etiquetas'}</span>
      </div>
      <div class="grid">${cardsHtml}</div>
    </body>
  </html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 1500);
    }
  }, 350);
}
