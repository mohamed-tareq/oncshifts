import type { LabValues, ReportType, Severity, SubUnit, UrgentFlag } from '../types/clinical';

export const APP_NAME = 'OncShifts';
export const SHIFT_TYPE_LABEL = '24h On-Call';

export const SUB_UNITS: Array<{
  id: SubUnit;
  label: string;
  short: string;
  color: string;
  badge: string;
}> = [
  {
    id: 'ward',
    label: 'Ward',
    short: 'Ward',
    color: 'bg-teal-600 text-white',
    badge: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-200 dark:border-teal-800',
  },
  {
    id: 'icu',
    label: 'PICU / ICU',
    short: 'ICU',
    color: 'bg-rose-600 text-white',
    badge: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800',
  },
  {
    id: 'daycare',
    label: 'Day Care / Chemo',
    short: 'Day Care',
    color: 'bg-indigo-600 text-white',
    badge: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-800',
  },
  {
    id: 'er',
    label: 'ER / Triage',
    short: 'ER',
    color: 'bg-amber-600 text-white',
    badge: 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800',
  },
];

export const SUB_UNIT_MAP = Object.fromEntries(SUB_UNITS.map((u) => [u.id, u])) as Record<
  SubUnit,
  (typeof SUB_UNITS)[number]
>;

export const SEVERITY_META: Record<
  Severity,
  { label: string; emoji: string; rank: number; pill: string; bar: string; dot: string }
> = {
  unstable: {
    label: 'Unstable',
    emoji: '🔴',
    rank: 0,
    pill: 'bg-red-100 text-red-800 border-red-300 dark:bg-red-950/70 dark:text-red-200 dark:border-red-800',
    bar: 'bg-red-500',
    dot: 'bg-red-500',
  },
  watcher: {
    label: 'Watcher',
    emoji: '🟡',
    rank: 1,
    pill: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-800',
    bar: 'bg-amber-400',
    dot: 'bg-amber-500',
  },
  stable: {
    label: 'Stable',
    emoji: '🟢',
    rank: 2,
    pill: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-800',
    bar: 'bg-emerald-500',
    dot: 'bg-emerald-500',
  },
};

export const URGENT_FLAGS: Array<{
  id: UrgentFlag;
  label: string;
  short: string;
  chip: string;
}> = [
  {
    id: 'febrile_neutropenia',
    label: 'Febrile Neutropenia',
    short: 'FN',
    chip: 'bg-red-600 text-white border-red-700',
  },
  {
    id: 'tls_risk',
    label: 'TLS Risk',
    short: 'TLS',
    chip: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-800',
  },
  {
    id: 'bleeding_risk',
    label: 'Bleeding Risk',
    short: 'Bleed',
    chip: 'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800',
  },
  {
    id: 'isolation',
    label: 'Isolation',
    short: 'Iso',
    chip: 'bg-slate-800 text-white border-slate-900 dark:bg-slate-200 dark:text-slate-900',
  },
  {
    id: 'central_line',
    label: 'Port-a-Cath / Central Line',
    short: 'Port/CVL',
    chip: 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700',
  },
  {
    id: 'active_chemo',
    label: 'Active Chemo',
    short: 'Chemo',
    chip: 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700',
  },
  {
    id: 'transfusion_dependent',
    label: 'Transfusion Need',
    short: 'Transf.',
    chip: 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700',
  },
];

export const URGENT_FLAG_MAP = Object.fromEntries(URGENT_FLAGS.map((f) => [f.id, f])) as Record<
  UrgentFlag,
  (typeof URGENT_FLAGS)[number]
>;

export const REPORT_TYPES: Array<{ id: ReportType; label: string }> = [
  { id: 'lab', label: 'Lab Report' },
  { id: 'imaging', label: 'CT / MRI / X-Ray' },
  { id: 'echo_us', label: 'Echo / Ultrasound' },
  { id: 'path_flow', label: 'Pathology / Flow' },
  { id: 'referral', label: 'Referral / Discharge' },
  { id: 'other', label: 'Other Document' },
];

export const REPORT_TYPE_MAP = Object.fromEntries(REPORT_TYPES.map((r) => [r.id, r])) as Record<
  ReportType,
  (typeof REPORT_TYPES)[number]
>;

export interface LabFieldDef {
  key: keyof LabValues;
  label: string;
  short: string;
  unit: string;
  group: 'cbc' | 'inf_renal' | 'lft' | 'tls';
  step: string;
  placeholder: string;
  criticalCheck?: (v: number) => 'critical' | 'warn' | null;
}

/**
 * Standard Egyptian hospital / outside lab units.
 * Thresholds are visual advisory highlights for pediatric hem/onc triage only.
 */
export const LAB_FIELDS: LabFieldDef[] = [
  {
    key: 'wbc',
    label: 'WBC (TLC)',
    short: 'WBC',
    unit: '×10³/µL',
    group: 'cbc',
    step: '0.01',
    placeholder: '4.5',
    criticalCheck: (v) => (v < 1.0 ? 'critical' : v < 3.0 || v > 50 ? 'warn' : null),
  },
  {
    key: 'anc',
    label: 'ANC',
    short: 'ANC',
    unit: 'cells/µL',
    group: 'cbc',
    step: '1',
    placeholder: '500',
    criticalCheck: (v) => (v < 500 ? 'critical' : v < 1000 ? 'warn' : null),
  },
  {
    key: 'neut_pct',
    label: 'Neutrophils',
    short: 'Neut%',
    unit: '%',
    group: 'cbc',
    step: '0.1',
    placeholder: '40',
  },
  {
    key: 'hb',
    label: 'Hemoglobin',
    short: 'Hb',
    unit: 'g/dL',
    group: 'cbc',
    step: '0.1',
    placeholder: '9.2',
    criticalCheck: (v) => (v < 7.0 ? 'critical' : v < 8.5 ? 'warn' : null),
  },
  {
    key: 'plt',
    label: 'Platelets',
    short: 'Plt',
    unit: '×10³/µL',
    group: 'cbc',
    step: '1',
    placeholder: '120',
    criticalCheck: (v) => (v < 20 ? 'critical' : v < 50 ? 'warn' : null),
  },
  {
    key: 'crp',
    label: 'CRP',
    short: 'CRP',
    unit: 'mg/L',
    group: 'inf_renal',
    step: '0.1',
    placeholder: '12',
    criticalCheck: (v) => (v >= 100 ? 'critical' : v >= 20 ? 'warn' : null),
  },
  {
    key: 'creat',
    label: 'Creatinine',
    short: 'Creat',
    unit: 'mg/dL',
    group: 'inf_renal',
    step: '0.01',
    placeholder: '0.45',
    criticalCheck: (v) => (v >= 1.5 ? 'critical' : v >= 0.9 ? 'warn' : null),
  },
  {
    key: 'alt',
    label: 'ALT (GPT)',
    short: 'ALT',
    unit: 'U/L',
    group: 'lft',
    step: '1',
    placeholder: '32',
    criticalCheck: (v) => (v >= 200 ? 'critical' : v >= 80 ? 'warn' : null),
  },
  {
    key: 'ast',
    label: 'AST (GOT)',
    short: 'AST',
    unit: 'U/L',
    group: 'lft',
    step: '1',
    placeholder: '28',
    criticalCheck: (v) => (v >= 200 ? 'critical' : v >= 80 ? 'warn' : null),
  },
  {
    key: 'bili',
    label: 'Total Bilirubin',
    short: 'Bili',
    unit: 'mg/dL',
    group: 'lft',
    step: '0.01',
    placeholder: '0.6',
    criticalCheck: (v) => (v >= 3.0 ? 'critical' : v >= 1.5 ? 'warn' : null),
  },
  {
    key: 'k',
    label: 'Potassium (K⁺)',
    short: 'K⁺',
    unit: 'mEq/L',
    group: 'tls',
    step: '0.1',
    placeholder: '4.1',
    criticalCheck: (v) => (v >= 5.8 || v < 2.8 ? 'critical' : v >= 5.2 || v < 3.3 ? 'warn' : null),
  },
  {
    key: 'uric',
    label: 'Uric Acid',
    short: 'Uric',
    unit: 'mg/dL',
    group: 'tls',
    step: '0.1',
    placeholder: '4.5',
    criticalCheck: (v) => (v >= 8.0 ? 'critical' : v >= 6.5 ? 'warn' : null),
  },
  {
    key: 'po4',
    label: 'Phosphorus (PO₄)',
    short: 'PO₄',
    unit: 'mg/dL',
    group: 'tls',
    step: '0.1',
    placeholder: '4.5',
    criticalCheck: (v) => (v >= 6.5 ? 'critical' : null),
  },
  {
    key: 'ca',
    label: 'Calcium (Ca)',
    short: 'Ca',
    unit: 'mg/dL',
    group: 'tls',
    step: '0.1',
    placeholder: '9.2',
    criticalCheck: (v) => (v < 7.0 ? 'critical' : v < 8.0 ? 'warn' : null),
  },
  {
    key: 'ldh',
    label: 'LDH',
    short: 'LDH',
    unit: 'U/L',
    group: 'tls',
    step: '1',
    placeholder: '320',
    criticalCheck: (v) => (v >= 1000 ? 'critical' : v >= 500 ? 'warn' : null),
  },
];

export const DEFAULT_EGYPTIAN_CENTERS = [
  'Al-Mokhtabar',
  'Al-Borg Lab',
  'Royal Lab',
  'Alfa Scan',
  'Cairo Scan',
  'Techno Scan',
  'Misr Radiology',
  'In-house Lab',
];

export const BLOOD_GROUPS = ['O+', 'O−', 'A+', 'A−', 'B+', 'B−', 'AB+', 'AB−', 'Pending'];
