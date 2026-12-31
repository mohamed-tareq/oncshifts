/**
 * Pure bedside calculator logic adapted from PedsOnc Pocket (MIT).
 * Zero DOM / React — easily unit-tested.
 * Clinical output strings stay English inside <En dir="ltr"> in both UI languages.
 */

export type ResultTone = 'ok' | 'warning' | 'critical' | 'info';

/* ------------------------------------------------------------------ */
/* ANC                                                                 */
/* ------------------------------------------------------------------ */

export type WbcUnit = 'k' | 'cells';

export interface AncInput {
  wbc: number | null;
  unit: WbcUnit;
  segs: number | null;
  bands: number | null;
}

export type AncErrorCode = 'wbc' | 'segs' | 'range';

export type AncResult =
  | {
      ok: true;
      anc: number;
      wbcCells: number;
      pct: number;
      code: 'profound' | 'severe' | 'moderate' | 'mild' | 'normal';
      label: string;
      tone: ResultTone;
      hyperleukocytosis: boolean;
    }
  | { ok: false; code: AncErrorCode };

export function calculateAnc({ wbc, unit, segs, bands }: AncInput): AncResult {
  if (wbc === null || !Number.isFinite(wbc) || wbc <= 0) return { ok: false, code: 'wbc' };
  if (segs === null || !Number.isFinite(segs)) return { ok: false, code: 'segs' };
  const bandPct = bands === null || !Number.isFinite(bands) ? 0 : bands;
  if (segs < 0 || segs > 100 || bandPct < 0 || bandPct > 100 || segs + bandPct > 100) {
    return { ok: false, code: 'range' };
  }

  const wbcCells = unit === 'k' ? wbc * 1000 : wbc;
  const pct = segs + bandPct;
  const anc = Math.round((wbcCells * pct) / 100);

  let code: 'profound' | 'severe' | 'moderate' | 'mild' | 'normal';
  let label: string;
  let tone: ResultTone;
  if (anc < 100) {
    code = 'profound';
    label = 'PROFOUND Neutropenia (<100/µL) — High sepsis risk!';
    tone = 'critical';
  } else if (anc < 500) {
    code = 'severe';
    label = 'SEVERE Neutropenia (<500/µL) — FN risk if febrile!';
    tone = 'critical';
  } else if (anc < 1000) {
    code = 'moderate';
    label = 'Moderate Neutropenia (500–999/µL)';
    tone = 'warning';
  } else if (anc < 1500) {
    code = 'mild';
    label = 'Mild Neutropenia (1,000–1,499/µL)';
    tone = 'warning';
  } else {
    code = 'normal';
    label = 'Normal (≥1,500/µL)';
    tone = 'ok';
  }

  return {
    ok: true,
    anc,
    wbcCells,
    pct,
    code,
    label,
    tone,
    hyperleukocytosis: wbcCells >= 100_000,
  };
}

export const HYPERLEUKOCYTOSIS_NOTE =
  'Hyperleukocytosis (WBC ≥100,000/µL): risk of leukostasis & TLS — hold routine PRBCs!';

/* ------------------------------------------------------------------ */
/* BSA, maintenance fluids & TLS hyperhydration                        */
/* ------------------------------------------------------------------ */

export interface BsaInput {
  weightKg: number | null;
  heightCm: number | null;
}

export interface BsaSuccess {
  ok: true;
  weightKg: number;
  heightCm: number;
  mosteller: number;
  haycock: number;
  maintenanceMlHr: number;
  tlsLowMlHr: number;
  tlsHighMlHr: number;
  infantFlag: boolean;
  bsaCapFlag: boolean;
}

export type BsaResult = BsaSuccess | { ok: false; code: 'weight' | 'height' };

export function maintenanceFluidMlHr(weightKg: number): number {
  if (weightKg <= 10) return weightKg * 4;
  if (weightKg <= 20) return 40 + (weightKg - 10) * 2;
  return 60 + (weightKg - 20) * 1;
}

export function calculateBsa({ weightKg, heightCm }: BsaInput): BsaResult {
  if (weightKg === null || !Number.isFinite(weightKg) || weightKg <= 0) {
    return { ok: false, code: 'weight' };
  }
  if (heightCm === null || !Number.isFinite(heightCm) || heightCm <= 0) {
    return { ok: false, code: 'height' };
  }

  const mosteller = Math.sqrt((heightCm * weightKg) / 3600);
  const haycock = 0.024265 * Math.pow(heightCm, 0.3964) * Math.pow(weightKg, 0.5378);

  return {
    ok: true,
    weightKg,
    heightCm,
    mosteller,
    haycock,
    maintenanceMlHr: maintenanceFluidMlHr(weightKg),
    tlsLowMlHr: (mosteller * 2000) / 24,
    tlsHighMlHr: (mosteller * 3000) / 24,
    infantFlag: weightKg < 10,
    bsaCapFlag: mosteller > 2.0,
  };
}

/* ------------------------------------------------------------------ */
/* Corrected calcium (Egyptian default: mg/dL & g/dL)                  */
/* ------------------------------------------------------------------ */

export type CalciumUnit = 'mgdl' | 'mmoll';
export type AlbuminUnit = 'gdl' | 'gl';

export type CorrectedCalciumResult =
  | {
      ok: true;
      corrected: number;
      unit: CalciumUnit;
      correctedMgDl: number;
      correctedMmolL: number;
    }
  | { ok: false; code: 'ca' | 'albumin' };

export function calculateCorrectedCalcium(input: {
  totalCa: number | null;
  caUnit: CalciumUnit;
  albumin: number | null;
  albuminUnit: AlbuminUnit;
}): CorrectedCalciumResult {
  const { totalCa, caUnit, albumin, albuminUnit } = input;
  if (totalCa === null || !Number.isFinite(totalCa) || totalCa <= 0) {
    return { ok: false, code: 'ca' };
  }
  if (albumin === null || !Number.isFinite(albumin) || albumin <= 0) {
    return { ok: false, code: 'albumin' };
  }
  const totalCaMgDl = caUnit === 'mgdl' ? totalCa : totalCa * 4;
  const albuminGdl = albuminUnit === 'gdl' ? albumin : albumin / 10;
  const correctedMgDl = totalCaMgDl + 0.8 * (4.0 - albuminGdl);
  const correctedMmolL = correctedMgDl / 4;
  return {
    ok: true,
    corrected: caUnit === 'mgdl' ? correctedMgDl : correctedMmolL,
    unit: caUnit,
    correctedMgDl,
    correctedMmolL,
  };
}

/* ------------------------------------------------------------------ */
/* Pediatric eGFR (bedside Schwartz CKiD 2009)                         */
/* ------------------------------------------------------------------ */

export type CreatinineUnit = 'mgdl' | 'umoll';

export type EgfrResult =
  | { ok: true; egfr: number; heightCm: number; scrMgDl: number }
  | { ok: false; code: 'height' | 'creatinine' };

export function calculateEgfr(input: {
  heightCm: number | null;
  creatinine: number | null;
  unit: CreatinineUnit;
}): EgfrResult {
  const { heightCm, creatinine, unit } = input;
  if (heightCm === null || !Number.isFinite(heightCm) || heightCm <= 0) {
    return { ok: false, code: 'height' };
  }
  if (creatinine === null || !Number.isFinite(creatinine) || creatinine <= 0) {
    return { ok: false, code: 'creatinine' };
  }
  const scrMgDl = unit === 'mgdl' ? creatinine : creatinine / 88.4;
  return { ok: true, egfr: (0.413 * heightCm) / scrMgDl, heightCm, scrMgDl };
}

/* ------------------------------------------------------------------ */
/* Urine output & fluid balance                                        */
/* ------------------------------------------------------------------ */

export type UrineOutputResult =
  | {
      ok: true;
      mlPerKgHr: number;
      code: 'severe' | 'low' | 'ok';
      tone: ResultTone;
      label: string;
      intakeMl: number | null;
      balanceMl: number | null;
    }
  | { ok: false; code: 'weight' | 'hours' | 'urine' | 'intake' };

export function calculateUrineOutput(input: {
  weightKg: number | null;
  hours: number | null;
  urineMl: number | null;
  intakeMl?: number | null;
}): UrineOutputResult {
  const { weightKg, hours, urineMl, intakeMl = null } = input;
  if (weightKg === null || !Number.isFinite(weightKg) || weightKg <= 0) {
    return { ok: false, code: 'weight' };
  }
  if (hours === null || !Number.isFinite(hours) || hours <= 0) {
    return { ok: false, code: 'hours' };
  }
  if (urineMl === null || !Number.isFinite(urineMl) || urineMl < 0) {
    return { ok: false, code: 'urine' };
  }
  if (intakeMl !== null && (!Number.isFinite(intakeMl) || intakeMl < 0)) {
    return { ok: false, code: 'intake' };
  }

  const mlPerKgHr = urineMl / (weightKg * hours);
  let code: 'severe' | 'low' | 'ok';
  let tone: ResultTone;
  let label: string;
  if (mlPerKgHr < 0.5) {
    code = 'severe';
    tone = 'critical';
    label = 'SEVERE OLIGURIA (<0.5 mL/kg/h) — urgent assessment!';
  } else if (mlPerKgHr < 1) {
    code = 'low';
    tone = 'warning';
    label = 'Low urine output (<1 mL/kg/h) — assess volume status and perfusion.';
  } else {
    code = 'ok';
    tone = 'ok';
    label = 'Urine output ≥1 mL/kg/h';
  }

  return {
    ok: true,
    mlPerKgHr,
    code,
    tone,
    label,
    intakeMl,
    balanceMl: intakeMl === null ? null : intakeMl - urineMl,
  };
}

/* ------------------------------------------------------------------ */
/* PRBC transfusion volume                                             */
/* ------------------------------------------------------------------ */

export const PRBC_DOSE_LOW = 10;
export const PRBC_DOSE_HIGH = 15;

export type PrbcResult =
  | {
      ok: true;
      weightKg: number;
      doseMlPerKg: number;
      totalMl: number;
      lowMl: number;
      highMl: number;
      outsideTypical: boolean;
      tone: ResultTone;
    }
  | { ok: false; code: 'weight' | 'dose' };

export function calculatePrbcVolume(input: {
  weightKg: number | null;
  doseMlPerKg: number | null;
}): PrbcResult {
  const { weightKg, doseMlPerKg } = input;
  if (weightKg === null || !Number.isFinite(weightKg) || weightKg <= 0) {
    return { ok: false, code: 'weight' };
  }
  if (doseMlPerKg === null || !Number.isFinite(doseMlPerKg) || doseMlPerKg <= 0 || doseMlPerKg > 30) {
    return { ok: false, code: 'dose' };
  }
  const outsideTypical = doseMlPerKg < PRBC_DOSE_LOW || doseMlPerKg > PRBC_DOSE_HIGH;
  return {
    ok: true,
    weightKg,
    doseMlPerKg,
    totalMl: weightKg * doseMlPerKg,
    lowMl: weightKg * PRBC_DOSE_LOW,
    highMl: weightKg * PRBC_DOSE_HIGH,
    outsideTypical,
    tone: outsideTypical ? 'warning' : 'info',
  };
}

/* ------------------------------------------------------------------ */
/* Dehydration deficit & replacement fluids                            */
/* ------------------------------------------------------------------ */

export type RehydrateHours = 24 | 48;

export type DehydrationResult =
  | {
      ok: true;
      weightKg: number;
      dehydrationPct: number;
      replaceHours: RehydrateHours;
      deficitMl: number;
      maintenanceMlHr: number;
      maintenanceMlDay: number;
      deficitMlHr: number;
      totalMlHr: number;
      bolus20Ml: number;
      severe: boolean;
    }
  | { ok: false; code: 'weight' | 'dehydration' | 'hours' };

export function calculateDehydrationPlan(input: {
  weightKg: number | null;
  dehydrationPct: number | null;
  replaceHours: RehydrateHours;
}): DehydrationResult {
  const { weightKg, dehydrationPct, replaceHours } = input;
  if (weightKg === null || !Number.isFinite(weightKg) || weightKg <= 0) {
    return { ok: false, code: 'weight' };
  }
  if (
    dehydrationPct === null ||
    !Number.isFinite(dehydrationPct) ||
    dehydrationPct < 0 ||
    dehydrationPct > 15
  ) {
    return { ok: false, code: 'dehydration' };
  }
  if (replaceHours !== 24 && replaceHours !== 48) return { ok: false, code: 'hours' };

  const deficitMl = weightKg * dehydrationPct * 10;
  const maintenanceMlHr = maintenanceFluidMlHr(weightKg);
  const deficitMlHr = deficitMl / replaceHours;

  return {
    ok: true,
    weightKg,
    dehydrationPct,
    replaceHours,
    deficitMl,
    maintenanceMlHr,
    maintenanceMlDay: maintenanceMlHr * 24,
    deficitMlHr,
    totalMlHr: maintenanceMlHr + deficitMlHr,
    bolus20Ml: weightKg * 20,
    severe: dehydrationPct >= 10,
  };
}

/* ------------------------------------------------------------------ */
/* TLS risk screening                                                  */
/* ------------------------------------------------------------------ */

export type TlsFeatureId = 'high-disease' | 'high-wbc' | 'high-labs' | 'int-wbc-ldh' | 'int-bulky';

export const TLS_FEATURES: ReadonlyArray<{ id: TlsFeatureId; level: 'high' | 'int'; label: string }> = [
  { id: 'high-disease', level: 'high', label: 'Burkitt lymphoma or mature B-ALL' },
  { id: 'high-wbc', level: 'high', label: 'WBC ≥100,000/µL (ALL/AML)' },
  { id: 'high-labs', level: 'high', label: 'Baseline elevated uric acid, K+, Phos, or AKI' },
  { id: 'int-wbc-ldh', level: 'int', label: 'WBC 25k–100k/µL or LDH >2× ULN' },
  { id: 'int-bulky', level: 'int', label: 'Bulky mediastinal or abdominal mass' },
];

export type TlsRiskLevel = 'high' | 'intermediate' | 'none';

export function assessTlsRisk(selected: Iterable<TlsFeatureId>): TlsRiskLevel {
  let level: TlsRiskLevel = 'none';
  for (const id of selected) {
    const f = TLS_FEATURES.find((x) => x.id === id);
    if (!f) continue;
    if (f.level === 'high') return 'high';
    level = 'intermediate';
  }
  return level;
}

export const TLS_GUIDANCE: Record<
  TlsRiskLevel,
  { level: TlsRiskLevel; tone: ResultTone; title: string; body: string }
> = {
  high: {
    level: 'high',
    tone: 'critical',
    title: 'HIGH RISK TLS',
    body: 'Start hyperhydration (no K+), telemetry, q4–6h TLS labs, and discuss rasburicase (check G6PD first!).',
  },
  intermediate: {
    level: 'intermediate',
    tone: 'warning',
    title: 'INTERMEDIATE RISK TLS',
    body: 'Start hydration, allopurinol prophylaxis, and q6–12h TLS labs.',
  },
  none: {
    level: 'none',
    tone: 'info',
    title: '',
    body: 'Select features above to see simplified TLS risk guidance.',
  },
};

import { parseNumericSafe } from './numeric';

/**
 * Helper used by the UI to parse a form field into a number or null.
 * Uses the shared safe clinical parser (supports dot, decimal comma, and Arabic digits;
 * rejects ambiguous inputs like 1,500 or 1,2.3).
 */
export function parseNumeric(raw: string): number | null {
  return parseNumericSafe(raw);
}

export { parseClinicalNumber, validateClinicalValue } from './numeric';
