/**
 * Reference antimicrobial regimens for pediatric oncology inpatients.
 * Adapted from PedsOnc Pocket (MIT). NOT prescribing orders — verify local FN protocol.
 *
 * PENDING PHARMACIST / CLINICIAN REVIEW (do not alter without sign-off):
 *  - pip-tazo maxMgPerDose is currently 4500 mg (confirm whether local policy caps piperacillin at 4000 mg).
 *  - gentamicin and amikacin have no fixed maxMgPerDose ceiling yet.
 *  - maintenanceFluidMlHr in calculators.ts has no adult upper cap yet.
 */

export type AntimicrobialGroup = 'antibiotic' | 'antifungal';

export interface AntimicrobialRegimen {
  id: string;
  name: string;
  group: AntimicrobialGroup;
  indication: string;
  mgPerKgPerDose: number;
  maxMgPerDose: number | null;
  interval: string;
  route: string;
  note: string;
}

export const ANTIMICROBIAL_REGIMENS: readonly AntimicrobialRegimen[] = [
  {
    id: 'pip-tazo',
    name: 'Piperacillin–tazobactam',
    group: 'antibiotic',
    indication: 'Empiric FN — anti-pseudomonal β-lactam',
    mgPerKgPerDose: 90,
    maxMgPerDose: 4500,
    interval: 'q6h',
    route: 'IV',
    note: 'Dose is piperacillin component (max 4.5 g/dose). Adjust for renal impairment.',
  },
  {
    id: 'cefepime',
    name: 'Cefepime',
    group: 'antibiotic',
    indication: 'Empiric FN — anti-pseudomonal β-lactam',
    mgPerKgPerDose: 50,
    maxMgPerDose: 2000,
    interval: 'q8h',
    route: 'IV',
    note: 'Max 2 g/dose. Adjust for renal impairment; neurotoxicity risk if renal function is poor.',
  },
  {
    id: 'ceftazidime',
    name: 'Ceftazidime',
    group: 'antibiotic',
    indication: 'Anti-pseudomonal β-lactam (alternative)',
    mgPerKgPerDose: 50,
    maxMgPerDose: 2000,
    interval: 'q8h',
    route: 'IV',
    note: 'Max 2 g/dose. No reliable Gram-positive coverage — add another agent if indicated.',
  },
  {
    id: 'meropenem',
    name: 'Meropenem',
    group: 'antibiotic',
    indication: 'Empiric FN — carbapenem alternative',
    mgPerKgPerDose: 20,
    maxMgPerDose: 1000,
    interval: 'q8h',
    route: 'IV',
    note: 'Max 1 g/dose routine FN. Severe/CNS: 40 mg/kg q8h (max 2 g) per protocol.',
  },
  {
    id: 'vancomycin',
    name: 'Vancomycin',
    group: 'antibiotic',
    indication: 'Add-on (CVC, skin/soft tissue, mucositis, instability)',
    mgPerKgPerDose: 15,
    maxMgPerDose: 2000,
    interval: 'q6–8h (per policy)',
    route: 'IV',
    note: 'Infuse over ≥60 min; monitor levels/AUC. Some formularies cap at 1 g/dose.',
  },
  {
    id: 'gentamicin',
    name: 'Gentamicin',
    group: 'antibiotic',
    indication: 'Add-on aminoglycoside (once daily)',
    mgPerKgPerDose: 7.5,
    maxMgPerDose: null,
    interval: 'q24h',
    route: 'IV',
    note: 'Children >1 month with normal renal function; monitor levels.',
  },
  {
    id: 'amikacin',
    name: 'Amikacin',
    group: 'antibiotic',
    indication: 'Add-on aminoglycoside (once daily)',
    mgPerKgPerDose: 15,
    maxMgPerDose: null,
    interval: 'q24h',
    route: 'IV',
    note: '15–20 mg/kg q24h per local protocol; adjust for renal function & monitor levels.',
  },
  {
    id: 'metronidazole',
    name: 'Metronidazole',
    group: 'antibiotic',
    indication: 'Anaerobic coverage (typhlitis / perianal)',
    mgPerKgPerDose: 7.5,
    maxMgPerDose: 500,
    interval: 'q8h',
    route: 'IV or PO',
    note: 'Max 500 mg/dose. Adjust for hepatic impairment.',
  },
  {
    id: 'clindamycin',
    name: 'Clindamycin',
    group: 'antibiotic',
    indication: 'Add-on (severe mucositis / skin & soft tissue)',
    mgPerKgPerDose: 10,
    maxMgPerDose: 900,
    interval: 'q8h',
    route: 'IV',
    note: 'Max 900 mg/dose. Verify local resistance.',
  },
  {
    id: 'liposomal-ampho-b',
    name: 'Liposomal amphotericin B',
    group: 'antifungal',
    indication: 'Antifungal — empiric / invasive mold',
    mgPerKgPerDose: 3,
    maxMgPerDose: null,
    interval: 'q24h',
    route: 'IV',
    note: '3 mg/kg empiric; 5 mg/kg invasive mold per protocol. Monitor K+, Mg2+, creatinine.',
  },
] as const;

export type AntimicrobialDoseResult =
  | {
      ok: true;
      regimen: AntimicrobialRegimen;
      weightKg: number;
      weightBasedMg: number;
      doseMg: number;
      capped: boolean;
    }
  | { ok: false; code: 'drug' | 'weight' };

export function calculateAntimicrobialDose(
  id: string,
  weightKg: number | null
): AntimicrobialDoseResult {
  const regimen = ANTIMICROBIAL_REGIMENS.find((r) => r.id === id);
  if (!regimen) return { ok: false, code: 'drug' };
  if (weightKg === null || !Number.isFinite(weightKg) || weightKg <= 0) {
    return { ok: false, code: 'weight' };
  }
  const weightBasedMg = regimen.mgPerKgPerDose * weightKg;
  const rounded = Math.round(weightBasedMg);
  const doseMg = regimen.maxMgPerDose !== null ? Math.min(rounded, regimen.maxMgPerDose) : rounded;
  return {
    ok: true,
    regimen,
    weightKg,
    weightBasedMg,
    doseMg,
    capped: regimen.maxMgPerDose !== null && weightBasedMg > regimen.maxMgPerDose,
  };
}
