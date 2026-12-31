/**
 * Safe clinical numeric parser & plausibility validator.
 *
 * Accepts:
 *  - Standard ASCII digits with dot (2.4)
 *  - Decimal comma (2,4 -> 2.4, 12,5 -> 12.5, 0,125 -> 0.125)
 *  - Arabic-Indic digits (٠١٢٣٤٥٦٧٨٩) and Persian digits (۰۱۲۳۴۵۶۷۸۹)
 *  - Arabic decimal separator (٫)
 *
 * Rejects (never silently turns 2,4 into 24 or 1,500 into 1.5/1500):
 *  - Multiple commas or multiple dots (e.g. 1,2,3 / 1.2.3)
 *  - Mixed comma and dot (e.g. 1,234.5 / 1.234,5)
 *  - Ambiguous single comma followed by exactly 3 digits after a non-zero integer (e.g. 1,500 / 13,500)
 *  - Non-numeric trailing characters
 */

export type ParseClinicalResult =
  | { ok: true; value: number; empty?: false }
  | { ok: true; value: null; empty: true }
  | { ok: false; code: 'ambiguous' | 'invalid'; message: string };

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_INDIC = '۰۱۲۳۴۵۶۷۸۹';

export function normalizeDigits(raw: string): string {
  let out = '';
  for (const ch of raw) {
    const ai = ARABIC_INDIC.indexOf(ch);
    if (ai >= 0) {
      out += String(ai);
      continue;
    }
    const pi = PERSIAN_INDIC.indexOf(ch);
    if (pi >= 0) {
      out += String(pi);
      continue;
    }
    if (ch === '٫') {
      out += '.';
      continue;
    }
    out += ch;
  }
  return out;
}

export function parseClinicalNumber(raw: string | null | undefined): ParseClinicalResult {
  if (raw == null) return { ok: true, value: null, empty: true };
  const cleaned = normalizeDigits(String(raw)).trim().replace(/\s+/g, '');
  if (!cleaned) return { ok: true, value: null, empty: true };

  // Strip optional leading minus or plus for separator checks
  const sign = cleaned.startsWith('-') ? '-' : cleaned.startsWith('+') ? '+' : '';
  const body = sign ? cleaned.slice(1) : cleaned;
  if (!body) {
    return { ok: false, code: 'invalid', message: 'Enter a valid number.' };
  }

  const commas = (body.match(/,/g) || []).length;
  const dots = (body.match(/\./g) || []).length;

  if (commas > 0 && dots > 0) {
    return {
      ok: false,
      code: 'ambiguous',
      message: 'Ambiguous separators — use only a dot for decimals (no commas).',
    };
  }
  if (commas > 1 || dots > 1) {
    return {
      ok: false,
      code: 'ambiguous',
      message: 'Too many decimal separators — enter a plain number like 12.5 or 1500.',
    };
  }

  let normalized = body;
  if (commas === 1) {
    const [intPart, fracPart] = body.split(',');
    // e.g. 1,500 or 13,500 is genuinely ambiguous (1.5 vs 1500).
    // 0,125 is clearly decimal 0.125; 2,4 and 12,5 are clearly decimal.
    if (fracPart.length === 3 && intPart !== '' && intPart !== '0') {
      return {
        ok: false,
        code: 'ambiguous',
        message: 'Ambiguous comma — write 1.5 for decimal or 1500 without comma.',
      };
    }
    normalized = `${intPart}.${fracPart}`;
  }

  // Must be strictly digits with optional single decimal point
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) {
    return { ok: false, code: 'invalid', message: 'Enter a valid number.' };
  }

  const num = Number(`${sign}${normalized}`);
  if (!Number.isFinite(num)) {
    return { ok: false, code: 'invalid', message: 'Enter a valid number.' };
  }

  return { ok: true, value: num };
}

/** Convenience wrapper returning number | null (never mis-parses commas!). */
export function parseNumericSafe(raw: string | null | undefined): number | null {
  const res = parseClinicalNumber(raw);
  return res.ok ? res.value : null;
}

export type ValidationLevel = 'ok' | 'extreme' | 'block';

export interface PlausibilityResult {
  level: ValidationLevel;
  message?: string;
}

export type ClinicalFieldKey =
  | 'weight_kg'
  | 'height_cm'
  | 'bsa'
  | 'wbc_k'
  | 'wbc_cells'
  | 'anc'
  | 'neut_pct'
  | 'bands_pct'
  | 'hb'
  | 'plt'
  | 'crp'
  | 'creat'
  | 'alt'
  | 'ast'
  | 'bili'
  | 'k'
  | 'uric'
  | 'po4'
  | 'ca'
  | 'ldh'
  | 'prbc_dose'
  | 'hours'
  | 'volume_ml';

interface RangeSpec {
  label: string;
  blockMin: number;
  blockMax: number;
  extremeMin?: number;
  extremeMax?: number;
}

const CLINICAL_RANGES: Record<ClinicalFieldKey, RangeSpec> = {
  weight_kg: { label: 'Weight (kg)', blockMin: 0.2, blockMax: 250, extremeMin: 0.5, extremeMax: 120 },
  height_cm: { label: 'Height (cm)', blockMin: 20, blockMax: 230, extremeMin: 35, extremeMax: 200 },
  bsa: { label: 'BSA (m²)', blockMin: 0.05, blockMax: 4.0, extremeMin: 0.1, extremeMax: 2.5 },
  wbc_k: { label: 'WBC (×10³/µL)', blockMin: 0, blockMax: 1000, extremeMax: 150 },
  wbc_cells: { label: 'WBC (cells/µL)', blockMin: 0, blockMax: 1_000_000, extremeMax: 150_000 },
  anc: { label: 'ANC (cells/µL)', blockMin: 0, blockMax: 500_000, extremeMax: 50_000 },
  neut_pct: { label: 'Neutrophils (%)', blockMin: 0, blockMax: 100 },
  bands_pct: { label: 'Bands (%)', blockMin: 0, blockMax: 100 },
  hb: { label: 'Hb (g/dL)', blockMin: 0.5, blockMax: 25, extremeMin: 3, extremeMax: 20 },
  plt: { label: 'Platelets (×10³/µL)', blockMin: 0, blockMax: 3000, extremeMax: 1200 },
  crp: { label: 'CRP (mg/L)', blockMin: 0, blockMax: 1000, extremeMax: 400 },
  creat: { label: 'Creatinine (mg/dL)', blockMin: 0.01, blockMax: 30, extremeMax: 10 },
  alt: { label: 'ALT (U/L)', blockMin: 0, blockMax: 20_000, extremeMax: 2000 },
  ast: { label: 'AST (U/L)', blockMin: 0, blockMax: 20_000, extremeMax: 2000 },
  bili: { label: 'Total Bilirubin (mg/dL)', blockMin: 0, blockMax: 60, extremeMax: 25 },
  k: { label: 'Potassium (mEq/L)', blockMin: 0.5, blockMax: 15, extremeMin: 2.0, extremeMax: 8.0 },
  uric: { label: 'Uric Acid (mg/dL)', blockMin: 0.1, blockMax: 40, extremeMax: 18 },
  po4: { label: 'Phosphorus (mg/dL)', blockMin: 0.2, blockMax: 30, extremeMax: 15 },
  ca: { label: 'Calcium (mg/dL)', blockMin: 1, blockMax: 25, extremeMin: 4.5, extremeMax: 15 },
  ldh: { label: 'LDH (U/L)', blockMin: 1, blockMax: 50_000, extremeMax: 10_000 },
  prbc_dose: { label: 'PRBC dose (mL/kg)', blockMin: 0.1, blockMax: 30, extremeMin: 5, extremeMax: 20 },
  hours: { label: 'Hours', blockMin: 0.1, blockMax: 168, extremeMax: 48 },
  volume_ml: { label: 'Volume (mL)', blockMin: 0, blockMax: 20_000, extremeMax: 6000 },
};

export function validateClinicalValue(
  key: ClinicalFieldKey,
  value: number | null | undefined
): PlausibilityResult {
  if (value == null) return { level: 'ok' };
  const spec = CLINICAL_RANGES[key];
  if (!Number.isFinite(value) || value < spec.blockMin || value > spec.blockMax) {
    return {
      level: 'block',
      message: `${spec.label} must be between ${spec.blockMin} and ${spec.blockMax}.`,
    };
  }
  if (
    (spec.extremeMin != null && value < spec.extremeMin) ||
    (spec.extremeMax != null && value > spec.extremeMax)
  ) {
    return {
      level: 'extreme',
      message: `Extreme value for ${spec.label} (${value}) — please double-check before saving.`,
    };
  }
  return { level: 'ok' };
}
