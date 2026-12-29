import type { LabValues, OcrStatus } from '../types/clinical';

export interface OcrParseResult {
  status: OcrStatus;
  rawText: string;
  confidence: number;
  extracted: Partial<LabValues>;
  matchedCount: number;
  error?: string;
}

/**
 * Regex patterns tailored to common Egyptian printed lab report layouts
 * (Al-Mokhtabar, Al-Borg, Royal Lab, hospital HIS printouts, etc.).
 */
const LAB_PATTERNS: Array<{
  key: keyof LabValues;
  patterns: RegExp[];
  min: number;
  max: number;
}> = [
  {
    key: 'wbc',
    patterns: [
      /(?:w\.?b\.?c\.?s?|t\.?l\.?c\.?|total\s+leuk\w*\s*count|white\s+blood\s+cells?)[^0-9]{0,20}(\d{1,3}(?:[.,]\d{1,2})?)/i,
    ],
    min: 0.05,
    max: 500,
  },
  {
    key: 'anc',
    patterns: [
      /(?:a\.?n\.?c\.?|absolute\s+neutrophil\w*)[^0-9]{0,20}(\d{1,3}(?:[.,]\d{3})|\d{2,6})/i,
    ],
    min: 0,
    max: 100000,
  },
  {
    key: 'neut_pct',
    patterns: [
      /(?:neutrophil\w*|segmented|polymorph\w*|neut\.?)[^0-9]{0,18}(\d{1,2}(?:[.,]\d)?)\s*%/i,
    ],
    min: 0,
    max: 100,
  },
  {
    key: 'hb',
    patterns: [
      /(?:ha?emoglobin|hgb|\bhb\b)[^0-9]{0,18}(\d{1,2}(?:[.,]\d{1,2})?)/i,
    ],
    min: 1.5,
    max: 24,
  },
  {
    key: 'plt',
    patterns: [
      /(?:platelets?|\bplt\b|thrombocytes?)[^0-9]{0,20}(\d{1,4}(?:[.,]\d{1,2})?)/i,
    ],
    min: 1,
    max: 2000,
  },
  {
    key: 'crp',
    patterns: [
      /(?:c\.?\s*-?\s*reactive\s*protein|\bcrp\b)[^0-9]{0,18}(\d{1,3}(?:[.,]\d{1,2})?)/i,
    ],
    min: 0,
    max: 600,
  },
  {
    key: 'creat',
    patterns: [
      /(?:creatinine|\bcreat\b|s\.?\s*creat)[^0-9]{0,18}(\d{1,2}(?:[.,]\d{1,2})?)/i,
    ],
    min: 0.05,
    max: 25,
  },
  {
    key: 'alt',
    patterns: [
      /(?:\balt\b|\bsgpt\b|\bgpt\b)[^0-9]{0,18}(\d{1,4}(?:[.,]\d)?)/i,
    ],
    min: 1,
    max: 10000,
  },
  {
    key: 'ast',
    patterns: [
      /(?:\bast\b|\bsgot\b|\bgot\b)[^0-9]{0,18}(\d{1,4}(?:[.,]\d)?)/i,
    ],
    min: 1,
    max: 10000,
  },
  {
    key: 'bili',
    patterns: [
      /(?:total\s+bilirubin|\bt\.?\s*bili\b|bilirubin\s*total)[^0-9]{0,18}(\d{1,2}(?:[.,]\d{1,2})?)/i,
    ],
    min: 0.05,
    max: 50,
  },
  {
    key: 'k',
    patterns: [
      /(?:potassium|(?:^|[\s,(])k\s*\+?\s*[:=\s])[^0-9]{0,12}(\d(?:[.,]\d{1,2})?)/im,
    ],
    min: 1.0,
    max: 12.0,
  },
  {
    key: 'uric',
    patterns: [
      /(?:uric\s*acid|\buric\b)[^0-9]{0,18}(\d{1,2}(?:[.,]\d{1,2})?)/i,
    ],
    min: 0.5,
    max: 30,
  },
  {
    key: 'po4',
    patterns: [
      /(?:phosphor\w*|\bpo4\b|phosphate)[^0-9]{0,18}(\d{1,2}(?:[.,]\d{1,2})?)/i,
    ],
    min: 0.5,
    max: 20,
  },
  {
    key: 'ca',
    patterns: [
      /(?:calcium\s*total|total\s*calcium|(?:^|[\s,(])ca\s*\+{0,2}\s*[:=\s])[^0-9]{0,12}(\d{1,2}(?:[.,]\d{1,2})?)/im,
    ],
    min: 3.0,
    max: 18.0,
  },
  {
    key: 'ldh',
    patterns: [
      /(?:\bldh\b|lactate\s*dehydrogenase)[^0-9]{0,18}(\d{2,5}(?:[.,]\d)?)/i,
    ],
    min: 20,
    max: 25000,
  },
];

function parseNumericToken(token: string, key: keyof LabValues): number | null {
  let clean = token.trim();
  // Egyptian printouts sometimes use comma as thousands separator (e.g. 1,450 for ANC)
  if (key === 'anc' && /^\d{1,3},\d{3}$/.test(clean)) {
    clean = clean.replace(/,/g, '');
  } else {
    clean = clean.replace(',', '.');
  }
  const n = Number.parseFloat(clean);
  return Number.isFinite(n) ? n : null;
}

export function extractEgyptianLabsFromText(rawText: string): Partial<LabValues> {
  const out: Partial<LabValues> = {};
  for (const field of LAB_PATTERNS) {
    for (const re of field.patterns) {
      const m = rawText.match(re);
      if (m && m[1]) {
        const val = parseNumericToken(m[1], field.key);
        if (val != null && val >= field.min && val <= field.max) {
          out[field.key] = val;
          break;
        }
      }
    }
  }
  // Auto-normalize common Egyptian unit quirk: some labs print Plt in cells/µL (e.g. 180,000) or WBC in cells/µL (e.g. 4,500)
  if (out.wbc != null && out.wbc > 500) {
    out.wbc = Number((out.wbc / 1000).toFixed(2));
  }
  return out;
}

/**
 * Lazy-loads Tesseract.js on demand so first app load stays tiny on slow 3G.
 * Once downloaded once, the service worker caches OCR assets for offline use.
 * Always wraps errors cleanly so photo saving never blocks if OCR fails.
 */
export async function runOfflineLabOcr(
  imageBlob: Blob,
  onProgress?: (pct: number, label: string) => void
): Promise<OcrParseResult> {
  try {
    onProgress?.(5, 'Loading offline scanner…');
    const tesseract = await import('tesseract.js');
    const result = await tesseract.recognize(imageBlob, 'eng', {
      logger: (msg) => {
        if (msg.status === 'recognizing text') {
          onProgress?.(Math.round(20 + (msg.progress || 0) * 75), 'Reading lab numbers…');
        } else if (msg.status === 'loading language traineddata') {
          onProgress?.(Math.round(10 + (msg.progress || 0) * 10), 'Loading OCR language pack…');
        }
      },
    });

    const rawText = result.data.text || '';
    const confidence = Math.round(result.data.confidence || 0);
    const extracted = extractEgyptianLabsFromText(rawText);
    const matchedCount = Object.keys(extracted).length;

    let status: OcrStatus = 'failed';
    if (matchedCount >= 3) status = 'success';
    else if (matchedCount >= 1) status = 'partial';

    onProgress?.(100, matchedCount > 0 ? `Found ${matchedCount} value(s)` : 'No values detected');

    return {
      status,
      rawText,
      confidence,
      extracted,
      matchedCount,
    };
  } catch (err) {
    return {
      status: 'failed',
      rawText: '',
      confidence: 0,
      extracted: {},
      matchedCount: 0,
      error:
        err instanceof Error
          ? err.message
          : 'Offline OCR unavailable. Photo is saved safely — enter key numbers manually.',
    };
  }
}

/**
 * Pre-downloads & warms the OCR language pack while online so future offline shifts work seamlessly.
 */
export async function warmOfflineOcrPack(
  onProgress?: (pct: number, label: string) => void
): Promise<{ ok: boolean; error?: string }> {
  try {
    onProgress?.(10, 'Downloading OCR engine…');
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 50;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, 160, 50);
      ctx.fillStyle = '#000';
      ctx.font = '20px sans-serif';
      ctx.fillText('WBC 4.5', 10, 32);
    }
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Canvas error'))), 'image/png')
    );
    const res = await runOfflineLabOcr(blob, onProgress);
    if (res.error) return { ok: false, error: res.error };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Download failed' };
  }
}
