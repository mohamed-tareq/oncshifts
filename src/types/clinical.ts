export type SubUnit = 'ward' | 'icu' | 'daycare' | 'er';
export type Severity = 'unstable' | 'watcher' | 'stable';
export type PatientStatus = 'active' | 'discharged';
export type UserRole = 'admin' | 'resident' | 'viewer';

export type UrgentFlag =
  | 'febrile_neutropenia'
  | 'tls_risk'
  | 'central_line'
  | 'isolation'
  | 'bleeding_risk'
  | 'active_chemo'
  | 'transfusion_dependent';

export type ReportType =
  | 'lab'
  | 'imaging'
  | 'echo_us'
  | 'path_flow'
  | 'referral'
  | 'other';

export type LabSourceType = 'in_house' | 'outside';
export type TaskPriority = 'urgent' | 'normal' | 'routine';
export type OcrStatus = 'none' | 'success' | 'partial' | 'failed';

export type SyncEntityType =
  | 'patient'
  | 'chemo_protocol'
  | 'handover'
  | 'task'
  | 'lab_entry'
  | 'report'
  | 'report_photo'
  | 'transfer'
  | 'audit_log';

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  role: UserRole;
  active: boolean;
  created_at: string;
}

export interface Patient {
  id: string;
  mrn: string;
  short_name: string;
  age_label: string;
  sex: 'M' | 'F';
  diagnosis: string;
  sub_unit: SubUnit;
  phone: string;
  address: string;
  status: PatientStatus;
  severity: Severity;
  blood_group: string;
  allergies: string;
  flags: UrgentFlag[];
  transfusion_thresholds: string;
  basic_history?: string;
  weight_kg: number | null;
  bsa: number | null;
  discharge_note?: string;
  deleted_at?: string | null;
  version: number;
  updated_by: string;
  updated_by_name: string;
  updated_at: string;
  created_at: string;
}

export interface ChemoProtocol {
  id: string;
  patient_id: string;
  protocol_name: string;
  cycle_number: number;
  cycle_start_date: string; // YYYY-MM-DD
  next_due_date: string; // YYYY-MM-DD or ''
  notes: string;
  active: boolean;
  updated_at: string;
}

export interface Handover {
  id: string;
  patient_id: string;
  shift_date: string; // YYYY-MM-DD (24h On-Call date)
  shift_label: string; // e.g. '24h On-Call · 2026-12-27'
  severity: Severity;
  summary: string; // I-PASS: Patient Summary
  watch_outs: string; // I-PASS: Situational Awareness / Contingency plans
  copied_from_id: string | null;
  conflict_of_id: string | null;
  conflict_resolved: boolean;
  /** Server updated_at this edit was based on — used to detect true offline edit conflicts. */
  base_updated_at?: string | null;
  deleted_at?: string | null;
  author_id: string;
  author_name: string;
  created_at: string;
  updated_at: string;
}

export interface TaskItem {
  id: string;
  patient_id: string;
  title: string;
  owner_name: string;
  priority: TaskPriority;
  due_shift_date: string; // YYYY-MM-DD
  is_done: boolean;
  carried_over: boolean;
  done_by: string | null;
  done_at: string | null;
  deleted_at?: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface LabValues {
  wbc?: number | null; // ×10³/µL
  anc?: number | null; // cells/µL
  neut_pct?: number | null; // %
  hb?: number | null; // g/dL
  plt?: number | null; // ×10³/µL
  crp?: number | null; // mg/L
  creat?: number | null; // mg/dL
  alt?: number | null; // U/L (GPT)
  ast?: number | null; // U/L (GOT)
  bili?: number | null; // mg/dL (Total Bilirubin)
  k?: number | null; // mEq/L
  uric?: number | null; // mg/dL
  po4?: number | null; // mg/dL
  ca?: number | null; // mg/dL
  ldh?: number | null; // U/L
}

export interface LabEntry extends LabValues {
  id: string;
  patient_id: string;
  source_type: LabSourceType;
  center_name: string;
  report_date: string; // YYYY-MM-DD
  report_id: string | null;
  notes: string;
  deleted_at?: string | null;
  created_by: string;
  created_at: string;
}

export interface ClinicalReport {
  id: string;
  patient_id: string;
  report_type: ReportType;
  source_type: LabSourceType;
  center_name: string;
  report_date: string; // YYYY-MM-DD
  title: string;
  notes: string;
  deleted_at?: string | null;
  created_by: string;
  created_at: string;
}

export interface ReportPhoto {
  id: string;
  report_id: string;
  patient_id: string;
  storage_path: string | null;
  thumb_path: string | null;
  local_blob?: Blob | null;
  local_thumb_blob?: Blob | null;
  ocr_status: OcrStatus;
  ocr_text?: string;
  page_order: number;
  size_bytes: number;
  mime_type: string;
  uploaded: boolean;
  deleted_at?: string | null;
  created_at: string;
}

export interface TransferLog {
  id: string;
  patient_id: string;
  from_unit: SubUnit;
  to_unit: SubUnit;
  reason: string;
  actor_name: string;
  created_at: string;
}

export interface AuditLog {
  id: string;
  patient_id: string | null;
  entity_type: SyncEntityType;
  entity_id: string;
  action: string;
  summary: string;
  actor_id: string;
  actor_name: string;
  created_at: string;
}

export interface SyncQueueItem {
  id?: number;
  entity_type: SyncEntityType;
  entity_id: string;
  operation: 'upsert' | 'delete' | 'upload_photo';
  payload: unknown;
  attempts: number;
  last_error: string | null;
  created_at: string;
}

export type AppMode = 'demo' | 'cloud';
export type AppTheme = 'system' | 'light' | 'dark';
export type AppLang = 'en' | 'ar';

export interface AppSettings {
  mode: AppMode;
  last_sync_at: string | null;
  last_backup_at: string | null;
  ocr_pack_cached: boolean;
  recent_centers: string[];
  whatsapp_initials_only: boolean;
  dark_mode: boolean;
  theme: AppTheme;
  lang: AppLang;
  /** Optional local SHA-256 salted PIN hash for quick lock screen on shared/ward phones. */
  pin_hash?: string | null;
  auto_lock_minutes?: number;
}
