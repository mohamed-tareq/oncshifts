import type { Patient } from '../types/clinical';

export function normalizeMrn(mrn: string): string {
  return mrn.trim().toLowerCase().replace(/\s+/g, '');
}

/**
 * Finds an existing patient (active OR archived/discharged) matching the MRN,
 * optionally excluding the patient currently being edited.
 */
export function findDuplicateMrn(
  patients: Patient[],
  mrn: string,
  excludePatientId?: string
): Patient | undefined {
  const target = normalizeMrn(mrn);
  if (!target) return undefined;
  return patients.find(
    (p) =>
      p.id !== excludePatientId &&
      !p.deleted_at &&
      normalizeMrn(p.mrn) === target
  );
}
