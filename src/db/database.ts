import Dexie, { type Table } from 'dexie';
import type {
  AppMode,
  AppSettings,
  AuditLog,
  ChemoProtocol,
  ClinicalReport,
  Handover,
  LabEntry,
  Patient,
  Profile,
  ReportPhoto,
  SyncQueueItem,
  TaskItem,
  TransferLog,
} from '../types/clinical';

export interface KVRecord {
  key: string;
  value: unknown;
}

class OncShiftsDB extends Dexie {
  profiles!: Table<Profile, string>;
  patients!: Table<Patient, string>;
  chemo_protocols!: Table<ChemoProtocol, string>;
  handovers!: Table<Handover, string>;
  tasks!: Table<TaskItem, string>;
  lab_entries!: Table<LabEntry, string>;
  reports!: Table<ClinicalReport, string>;
  report_photos!: Table<ReportPhoto, string>;
  transfers!: Table<TransferLog, string>;
  audit_logs!: Table<AuditLog, string>;
  sync_queue!: Table<SyncQueueItem, number>;
  kv!: Table<KVRecord, string>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      profiles: 'id, username, role, active',
      patients: 'id, mrn, sub_unit, status, severity, updated_at',
      chemo_protocols: 'id, patient_id, active',
      handovers: 'id, patient_id, shift_date, created_at, conflict_resolved',
      tasks: 'id, patient_id, is_done, due_shift_date, owner_name, priority',
      lab_entries: 'id, patient_id, report_date, report_id, created_at',
      reports: 'id, patient_id, report_type, report_date, created_at',
      report_photos: 'id, report_id, patient_id, uploaded, created_at',
      transfers: 'id, patient_id, created_at',
      audit_logs: 'id, patient_id, entity_type, created_at',
      sync_queue: '++id, entity_type, entity_id, operation, created_at',
      kv: 'key',
    });
  }
}

/**
 * Isolated databases so Cloud patient data can NEVER leak into Demo Mode:
 *  - cloudDb keeps the original 'oncshifts_db_v1' name to preserve existing local data.
 *  - demoDb uses its own 'oncshifts_demo_v1' database.
 */
export const cloudDb = new OncShiftsDB('oncshifts_db_v1');
export const demoDb = new OncShiftsDB('oncshifts_demo_v1');

export let db: OncShiftsDB = demoDb;

export function setActiveDbMode(mode: AppMode): OncShiftsDB {
  db = mode === 'cloud' ? cloudDb : demoDb;
  return db;
}

export const DEFAULT_SETTINGS: AppSettings = {
  mode: 'demo',
  last_sync_at: null,
  last_backup_at: null,
  ocr_pack_cached: false,
  recent_centers: [
    'Al-Mokhtabar',
    'Al-Borg Lab',
    'Royal Lab',
    'Alfa Scan',
    'Cairo Scan',
    'Techno Scan',
  ],
  whatsapp_initials_only: false,
  dark_mode: false,
  theme: 'system',
  lang: 'en',
  pin_hash: null,
  auto_lock_minutes: 5,
};

/** Global app settings live in cloudDb.kv so theme/lang/PIN persist across modes. */
export async function getSettings(): Promise<AppSettings> {
  const row = await cloudDb.kv.get('settings');
  if (!row || !row.value) return DEFAULT_SETTINGS;
  return { ...DEFAULT_SETTINGS, ...(row.value as Partial<AppSettings>) };
}

export async function saveSettings(partial: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getSettings();
  const next = { ...current, ...partial };
  await cloudDb.kv.put({ key: 'settings', value: next });
  return next;
}

export async function queueMutation(
  entity_type: SyncQueueItem['entity_type'],
  entity_id: string,
  operation: SyncQueueItem['operation'],
  payload: unknown
): Promise<void> {
  const settings = await getSettings();
  if (settings.mode === 'demo') return; // Demo mode stays purely local
  await cloudDb.sync_queue.add({
    entity_type,
    entity_id,
    operation,
    payload,
    attempts: 0,
    last_error: null,
    created_at: new Date().toISOString(),
  });
}

export async function clearClinicalData(target: OncShiftsDB = db): Promise<void> {
  await Promise.all([
    target.patients.clear(),
    target.chemo_protocols.clear(),
    target.handovers.clear(),
    target.tasks.clear(),
    target.lab_entries.clear(),
    target.reports.clear(),
    target.report_photos.clear(),
    target.transfers.clear(),
    target.audit_logs.clear(),
    target.sync_queue.clear(),
  ]);
}

/** Clears all cloud PHI from the device on sign-out without touching Demo Mode data. */
export async function clearCloudDataOnSignOut(): Promise<void> {
  await clearClinicalData(cloudDb);
  await cloudDb.profiles.clear();
  await cloudDb.kv.delete('active_user');
  await cloudDb.kv.delete('patient_conflicts');
}
