import { describe, expect, it } from 'vitest';
import { formatPatientWhatsApp, formatUnitWhatsApp } from './whatsapp';
import type { Handover, LabEntry, Patient, TaskItem } from '../types/clinical';

const basePt: Patient = {
  id: 'p1',
  mrn: '2026-1142',
  short_name: 'Youssef M.',
  age_label: '6y',
  sex: 'M',
  diagnosis: 'B-ALL',
  sub_unit: 'icu',
  phone: '0100 000 1142',
  address: 'Mansoura',
  status: 'active',
  severity: 'unstable',
  blood_group: 'O+',
  allergies: 'ceftriaxone',
  flags: ['febrile_neutropenia', 'tls_risk'],
  transfusion_thresholds: 'Plt < 20',
  weight_kg: 20,
  bsa: 0.8,
  version: 1,
  updated_by: 'u1',
  updated_by_name: 'Dr. A',
  updated_at: '2026-12-30T08:00:00Z',
  created_at: '2026-12-28T08:00:00Z',
};

const prevHo: Handover = {
  id: 'h1',
  patient_id: 'p1',
  shift_date: '2026-12-29',
  shift_label: '24h On-Call · 29 Dec',
  severity: 'watcher',
  summary: 'Febrile, started pip-tazo.',
  watch_outs: '',
  copied_from_id: null,
  conflict_of_id: null,
  conflict_resolved: true,
  author_id: 'u1',
  author_name: 'Dr. A',
  created_at: '2026-12-29T08:00:00Z',
  updated_at: '2026-12-29T08:00:00Z',
};

const latestHo: Handover = {
  id: 'h2',
  patient_id: 'p1',
  shift_date: '2026-12-30',
  shift_label: '24h On-Call · 30 Dec',
  severity: 'unstable',
  summary: 'Afebrile since 6 am.',
  watch_outs: 'hypotension',
  copied_from_id: 'h1',
  conflict_of_id: null,
  conflict_resolved: true,
  author_id: 'u1',
  author_name: 'Dr. A',
  created_at: '2026-12-30T08:00:00Z',
  updated_at: '2026-12-30T08:00:00Z',
};

const lab: LabEntry = {
  id: 'l1',
  patient_id: 'p1',
  source_type: 'in_house',
  center_name: 'In-house Lab',
  report_date: '2026-12-30',
  report_id: null,
  anc: 80,
  plt: 9,
  notes: '',
  created_by: 'Dr. A',
  created_at: '2026-12-30T07:00:00Z',
};

const task: TaskItem = {
  id: 't1',
  patient_id: 'p1',
  title: 'repeat CBC',
  owner_name: 'Dr. A',
  priority: 'normal',
  due_shift_date: '2026-12-30',
  is_done: false,
  carried_over: false,
  done_by: null,
  done_at: null,
  created_by: 'Dr. A',
  created_at: '2026-12-30T07:00:00Z',
  updated_at: '2026-12-30T07:00:00Z',
};

describe('Phase 3: WhatsApp privacy-safe format', () => {
  it('includes allergy, previous, and new data — omitting MRN, phone, address, BG, flags, chemo', () => {
    const out = formatPatientWhatsApp({
      patient: basePt,
      handover: latestHo,
      previousHandover: prevHo,
      latestLab: lab,
      openTasks: [task],
      initialsOnly: true,
    });
    expect(out).toContain('*Youssef M.*');
    expect(out).toContain('⚠ Allergy: ceftriaxone');
    expect(out).toContain('Previous (29 Dec):');
    expect(out).toContain('Febrile, started pip-tazo.');
    expect(out).toContain('New (30 Dec):');
    expect(out).toContain('Afebrile since 6 am.');
    expect(out).toContain('ANC 80 · Plt 9');
    expect(out).toContain('Watch: hypotension');
    expect(out).toContain('Pending: repeat CBC');

    // Privacy omissions
    expect(out).not.toContain('2026-1142');
    expect(out).not.toContain('0100 000 1142');
    expect(out).not.toContain('Mansoura');
    expect(out).not.toContain('O+');
    expect(out).not.toContain('Flags:');
    expect(out).not.toContain('Chemo:');
  });

  it('omits Allergy line when none known and skips Previous when absent', () => {
    const out = formatPatientWhatsApp({
      patient: { ...basePt, allergies: 'None known' },
      handover: latestHo,
      openTasks: [],
      initialsOnly: true,
    });
    expect(out).not.toContain('Allergy');
    expect(out).not.toContain('Previous');
  });

  it('adds age ONLY when full names collide inside unit export', () => {
    const pt2: Patient = { ...basePt, id: 'p2', short_name: 'Youssef M.', age_label: '9y' };
    const unitOut = formatUnitWhatsApp({
      unitLabel: 'ICU',
      items: [
        { patient: basePt, handover: latestHo, openTasks: [] },
        { patient: pt2, handover: latestHo, openTasks: [] },
      ],
      initialsOnly: false,
      shiftDate: '2026-12-30',
    });
    expect(unitOut).toContain('*Youssef M. (6y)*');
    expect(unitOut).toContain('*Youssef M. (9y)*');
  });
});
