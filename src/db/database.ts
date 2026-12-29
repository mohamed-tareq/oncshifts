import Dexie, { type Table } from 'dexie';
import type {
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

  constructor() {
    super('oncshifts_db_v1');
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

export const db = new OncShiftsDB();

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
};

export async function getSettings(): Promise<AppSettings> {
  const row = await db.kv.get('settings');
  if (!row || !row.value) return DEFAULT_SETTINGS;
  return { ...DEFAULT_SETTINGS, ...(row.value as Partial<AppSettings>) };
}

export async function saveSettings(partial: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getSettings();
  const next = { ...current, ...partial };
  await db.kv.put({ key: 'settings', value: next });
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
  await db.sync_queue.add({
    entity_type,
    entity_id,
    operation,
    payload,
    attempts: 0,
    last_error: null,
    created_at: new Date().toISOString(),
  });
}

export async function clearClinicalData(): Promise<void> {
  await Promise.all([
    db.patients.clear(),
    db.chemo_protocols.clear(),
    db.handovers.clear(),
    db.tasks.clear(),
    db.lab_entries.clear(),
    db.reports.clear(),
    db.report_photos.clear(),
    db.transfers.clear(),
    db.audit_logs.clear(),
    db.sync_queue.clear(),
  ]);
}
