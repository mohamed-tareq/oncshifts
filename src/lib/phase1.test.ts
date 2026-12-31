import { describe, expect, it } from 'vitest';
import { calculateAnc, calculateBsa, calculateCorrectedCalcium, calculateEgfr } from './calculators';
import { calcCycleDay } from './dates';
import { calculateAntimicrobialDose } from './medications';
import { parseClinicalNumber, parseNumericSafe, validateClinicalValue } from './numeric';
import { extractEgyptianLabsFromText } from './ocr';
import { findDuplicateMrn } from './patients';
import type { Patient } from '../types/clinical';

describe('Phase 1: shared clinical numeric parser', () => {
  it('parses decimal dot and decimal comma cleanly (no 2,4 -> 24 bug)', () => {
    expect(parseNumericSafe('2.4')).toBe(2.4);
    expect(parseNumericSafe('2,4')).toBe(2.4);
    expect(parseNumericSafe('12,5')).toBe(12.5);
    expect(parseNumericSafe('0,125')).toBe(0.125);
    expect(parseNumericSafe('1,5')).toBe(1.5);
  });

  it('parses Arabic-Indic and Persian digits and Arabic decimal separator', () => {
    expect(parseNumericSafe('٢,٤')).toBe(2.4);
    expect(parseNumericSafe('٢.٤')).toBe(2.4);
    expect(parseNumericSafe('١٢٫٥')).toBe(12.5);
    expect(parseNumericSafe('۵۰')).toBe(50);
  });

  it('rejects ambiguous separators and junk input', () => {
    expect(parseClinicalNumber('1,500').ok).toBe(false);
    expect(parseClinicalNumber('13,500').ok).toBe(false);
    expect(parseClinicalNumber('1,234.5').ok).toBe(false);
    expect(parseClinicalNumber('1.234,5').ok).toBe(false);
    expect(parseClinicalNumber('1,2,3').ok).toBe(false);
    expect(parseClinicalNumber('1.2.3').ok).toBe(false);
    expect(parseClinicalNumber('2.4abc').ok).toBe(false);
  });

  it('treats empty input as ok + null', () => {
    const empty = parseClinicalNumber('   ');
    expect(empty.ok).toBe(true);
    if (empty.ok) expect(empty.value).toBeNull();
  });
});

describe('Phase 1: ANC calculator & plausibility checks', () => {
  it('computes ANC 1,200 (not 12,000) when WBC is entered as 2,4 with 50% segs', () => {
    const wbc = parseNumericSafe('2,4');
    const anc = calculateAnc({ wbc, unit: 'k', segs: 50, bands: 0 });
    expect(anc.ok).toBe(true);
    if (anc.ok) {
      expect(anc.anc).toBe(1200);
      expect(anc.code).toBe('mild');
    }
  });

  it('blocks impossible values and flags extreme values', () => {
    expect(validateClinicalValue('weight_kg', -5).level).toBe('block');
    expect(validateClinicalValue('wbc_k', 9999).level).toBe('block');
    expect(validateClinicalValue('hb', 30).level).toBe('block');
    expect(validateClinicalValue('neut_pct', 120).level).toBe('block');

    expect(validateClinicalValue('weight_kg', 150).level).toBe('extreme');
    expect(validateClinicalValue('wbc_k', 220).level).toBe('extreme');
    expect(validateClinicalValue('hb', 2.5).level).toBe('extreme');
    expect(validateClinicalValue('weight_kg', 20).level).toBe('ok');
  });
});

describe('Phase 1: antimicrobial dose caps (unchanged pending pharmacist review)', () => {
  it('caps cefepime at 2000 mg and meropenem at 1000 mg', () => {
    const cef = calculateAntimicrobialDose('cefepime', 60);
    expect(cef.ok).toBe(true);
    if (cef.ok) {
      expect(cef.doseMg).toBe(2000);
      expect(cef.capped).toBe(true);
    }

    const mero = calculateAntimicrobialDose('meropenem', 70);
    expect(mero.ok).toBe(true);
    if (mero.ok) {
      expect(mero.doseMg).toBe(1000);
      expect(mero.capped).toBe(true);
    }
  });

  it('retains current pip-tazo 4500 mg cap pending pharmacist sign-off', () => {
    const pt = calculateAntimicrobialDose('pip-tazo', 60);
    expect(pt.ok).toBe(true);
    if (pt.ok) {
      expect(pt.doseMg).toBe(4500);
      expect(pt.capped).toBe(true);
    }
  });

  it('calculates BSA, corrected calcium, and Schwartz eGFR accurately', () => {
    const bsa = calculateBsa({ weightKg: 20, heightCm: 110 });
    expect(bsa.ok).toBe(true);
    if (bsa.ok) expect(bsa.maintenanceMlHr).toBe(60);

    const ca = calculateCorrectedCalcium({
      totalCa: 8.0,
      caUnit: 'mgdl',
      albumin: 2.5,
      albuminUnit: 'gdl',
    });
    expect(ca.ok).toBe(true);
    if (ca.ok) expect(ca.correctedMgDl).toBeCloseTo(9.2, 2);

    const egfr = calculateEgfr({ heightCm: 100, creatinine: 0.5, unit: 'mgdl' });
    expect(egfr.ok).toBe(true);
    if (egfr.ok) expect(Math.round(egfr.egfr)).toBe(83);
  });
});

describe('Phase 1: DST-safe calcCycleDay', () => {
  it('counts calendar days accurately across Egypt summer-time spring forward & fall back', () => {
    expect(calcCycleDay('2026-04-23', '2026-04-25')).toBe(3);
    expect(calcCycleDay('2026-04-24', '2026-04-24')).toBe(1);
    expect(calcCycleDay('2026-10-29', '2026-10-31')).toBe(3);
    expect(calcCycleDay('2026-01-01', '2026-01-14')).toBe(14);
  });
});

describe('Phase 1: duplicate MRN detection', () => {
  const samplePatients: Patient[] = [
    {
      id: 'p1',
      mrn: '2026-1142',
      short_name: 'A.M.',
      age_label: '6y',
      sex: 'M',
      diagnosis: 'ALL',
      sub_unit: 'ward',
      phone: '',
      address: '',
      status: 'active',
      severity: 'stable',
      blood_group: 'O+',
      allergies: 'None known',
      flags: [],
      transfusion_thresholds: '',
      weight_kg: 20,
      bsa: 0.8,
      version: 1,
      updated_by: 'u1',
      updated_by_name: 'Dr. A',
      updated_at: '2026-12-01T00:00:00Z',
      created_at: '2026-12-01T00:00:00Z',
    },
    {
      id: 'p2',
      mrn: '2026-0712',
      short_name: 'S.R.',
      age_label: '5y',
      sex: 'F',
      diagnosis: 'ALL',
      sub_unit: 'ward',
      phone: '',
      address: '',
      status: 'discharged',
      severity: 'stable',
      blood_group: 'A-',
      allergies: 'None known',
      flags: [],
      transfusion_thresholds: '',
      weight_kg: 18,
      bsa: 0.75,
      version: 1,
      updated_by: 'u1',
      updated_by_name: 'Dr. A',
      updated_at: '2026-12-01T00:00:00Z',
      created_at: '2026-12-01T00:00:00Z',
    },
  ];

  it('finds active and archived MRN matches ignoring case and whitespace', () => {
    expect(findDuplicateMrn(samplePatients, ' 2026-1142 ')?.id).toBe('p1');
    expect(findDuplicateMrn(samplePatients, '2026-0712')?.status).toBe('discharged');
    expect(findDuplicateMrn(samplePatients, '2026-1142', 'p1')).toBeUndefined();
    expect(findDuplicateMrn(samplePatients, '9999-0000')).toBeUndefined();
  });
});

describe('OCR regression check', () => {
  it('extracts Egyptian lab format including K+', () => {
    const out = extractEgyptianLabsFromText('WBC 0.45 Neut 20% Hb 7.1 Plt 18 CRP 120 K+: 5.4');
    expect(out.wbc).toBe(0.45);
    expect(out.hb).toBe(7.1);
    expect(out.plt).toBe(18);
    expect(out.k).toBe(5.4);
  });
});
