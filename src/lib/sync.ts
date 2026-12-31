import { cloudDb, db, queueMutation, saveSettings } from '../db/database';
import { isCloudConfigured, PHOTO_BUCKET, supabase } from './supabase';
import type {
  AuditLog,
  ChemoProtocol,
  ClinicalReport,
  Handover,
  LabEntry,
  Patient,
  Profile,
  ReportPhoto,
  SyncEntityType,
  TaskItem,
  TransferLog,
} from '../types/clinical';

export interface SyncStatusSummary {
  pendingCount: number;
  failedCount: number;
  lastError: string | null;
  syncedAt: string | null;
  deactivated?: boolean;
}

export interface PatientConflict {
  patient_id: string;
  remote: Patient;
  local: Patient;
  detected_at: string;
}

const TABLE_MAP: Record<Exclude<SyncEntityType, 'report_photo'>, string> = {
  patient: 'patients',
  chemo_protocol: 'chemo_protocols',
  handover: 'handovers',
  task: 'tasks',
  lab_entry: 'lab_entries',
  report: 'reports',
  transfer: 'transfers',
  audit_log: 'audit_logs',
};

let isSyncing = false;

/**
 * Pure conflict helper for unit testing:
 * Returns true if a remote handover edit truly conflicts with an incoming local edit
 * (comparing against the version the local edit was BASED on, NOT created_at).
 */
export function hasHandoverConflict(params: {
  remoteUpdatedAt: string | null | undefined;
  remoteSummary: string;
  remoteWatchOuts: string;
  incomingBaseUpdatedAt: string | null | undefined;
  incomingSummary: string;
  incomingWatchOuts: string;
}): boolean {
  const {
    remoteUpdatedAt,
    remoteSummary,
    remoteWatchOuts,
    incomingBaseUpdatedAt,
    incomingSummary,
    incomingWatchOuts,
  } = params;
  if (!remoteUpdatedAt || !incomingBaseUpdatedAt) return false;
  const remoteMs = new Date(remoteUpdatedAt).getTime();
  const baseMs = new Date(incomingBaseUpdatedAt).getTime();
  if (!Number.isFinite(remoteMs) || !Number.isFinite(baseMs)) return false;
  const contentDiffers =
    remoteSummary !== incomingSummary || remoteWatchOuts !== incomingWatchOuts;
  return remoteMs > baseMs && contentDiffers;
}

/**
 * Pure helper: checks whether a pulled remote record should overwrite a local record.
 * Never overwrites a row that still has unsent changes in sync_queue.
 */
export function canApplyRemoteRecord(
  entityType: SyncEntityType,
  entityId: string,
  pendingKeys: Set<string>
): boolean {
  return !pendingKeys.has(`${entityType}:${entityId}`);
}

export async function getPendingQueueCount(): Promise<{ pending: number; failed: number }> {
  const items = await cloudDb.sync_queue.toArray();
  return {
    pending: items.length,
    failed: items.filter((i) => i.attempts > 0 && i.last_error).length,
  };
}

export async function getPendingEntityIds(): Promise<Set<string>> {
  const items = await cloudDb.sync_queue.toArray();
  return new Set(items.map((i) => `${i.entity_type}:${i.entity_id}`));
}

export async function getPatientConflicts(): Promise<PatientConflict[]> {
  const row = await cloudDb.kv.get('patient_conflicts');
  return Array.isArray(row?.value) ? (row.value as PatientConflict[]) : [];
}

export async function savePatientConflicts(list: PatientConflict[]): Promise<void> {
  await cloudDb.kv.put({ key: 'patient_conflicts', value: list });
}

/**
 * Pushes local offline mutations to Supabase and pulls latest updates.
 * - Checks if the signed-in user was deactivated by admin.
 * - Never overwrites records still sitting in sync_queue during pull.
 * - Detects true handover conflicts using base_updated_at (no false conflicts on 2nd edit).
 * - Detects patient version conflicts instead of silent last-write-wins.
 * - Fails loudly when thumbnail uploads error instead of swallowing them.
 */
export async function syncWithSupabase(): Promise<SyncStatusSummary> {
  if (!isCloudConfigured || !supabase || !navigator.onLine || isSyncing) {
    const counts = await getPendingQueueCount();
    return { pendingCount: counts.pending, failedCount: counts.failed, lastError: null, syncedAt: null };
  }

  isSyncing = true;
  let lastError: string | null = null;

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      const counts = await getPendingQueueCount();
      return { pendingCount: counts.pending, failedCount: counts.failed, lastError: null, syncedAt: null };
    }

    // 0. Check if user was deactivated by unit admin since last connection
    const { data: myProf } = await supabase
      .from('profiles')
      .select('active')
      .eq('id', sessionData.session.user.id)
      .maybeSingle();

    if (myProf && myProf.active === false) {
      return {
        pendingCount: (await getPendingQueueCount()).pending,
        failedCount: 0,
        lastError: 'Your account was deactivated by the unit admin.',
        syncedAt: null,
        deactivated: true,
      };
    }

    // 1. Push queued mutations FIFO
    const queue = await cloudDb.sync_queue.orderBy('id').toArray();
    for (const item of queue) {
      try {
        if (item.entity_type === 'report_photo' && item.operation === 'upload_photo') {
          const photo = await cloudDb.report_photos.get(item.entity_id);
          if (!photo) {
            if (item.id != null) await cloudDb.sync_queue.delete(item.id);
            continue;
          }
          if (!photo.uploaded && photo.local_blob) {
            const path = `${photo.patient_id}/${photo.report_id}/${photo.id}.jpg`;
            const thumbPath = `${photo.patient_id}/${photo.report_id}/${photo.id}_thumb.jpg`;

            const upMain = await supabase.storage.from(PHOTO_BUCKET).upload(path, photo.local_blob, {
              contentType: photo.mime_type || 'image/jpeg',
              upsert: true,
            });
            if (upMain.error) throw new Error(`Photo upload failed: ${upMain.error.message}`);

            if (photo.local_thumb_blob) {
              const upThumb = await supabase.storage
                .from(PHOTO_BUCKET)
                .upload(thumbPath, photo.local_thumb_blob, {
                  contentType: 'image/jpeg',
                  upsert: true,
                });
              if (upThumb.error) {
                throw new Error(`Thumbnail upload failed: ${upThumb.error.message}`);
              }
            }

            const meta = {
              id: photo.id,
              report_id: photo.report_id,
              patient_id: photo.patient_id,
              storage_path: path,
              thumb_path: photo.local_thumb_blob ? thumbPath : null,
              ocr_status: photo.ocr_status,
              page_order: photo.page_order,
              size_bytes: photo.size_bytes,
              mime_type: photo.mime_type,
              created_at: photo.created_at,
            };
            const { error: dbErr } = await supabase.from('report_photos').upsert(meta);
            if (dbErr) throw dbErr;

            await cloudDb.report_photos.update(photo.id, {
              storage_path: path,
              thumb_path: meta.thumb_path,
              uploaded: true,
            });
          }
        } else if (item.entity_type !== 'report_photo') {
          const table = TABLE_MAP[item.entity_type];
          if (item.operation === 'delete') {
            const { error } = await supabase.from(table).delete().eq('id', item.entity_id);
            if (error) throw error;
          } else {
            // Handover conflict check using base_updated_at (fixes false conflicts on 2nd edit!)
            if (item.entity_type === 'handover') {
              const incoming = item.payload as Handover;
              const { data: remote } = await supabase
                .from('handovers')
                .select('id, updated_at, author_name, summary, watch_outs')
                .eq('id', incoming.id)
                .maybeSingle();

              if (
                remote &&
                hasHandoverConflict({
                  remoteUpdatedAt: remote.updated_at,
                  remoteSummary: remote.summary || '',
                  remoteWatchOuts: remote.watch_outs || '',
                  incomingBaseUpdatedAt: incoming.base_updated_at,
                  incomingSummary: incoming.summary || '',
                  incomingWatchOuts: incoming.watch_outs || '',
                })
              ) {
                const snapshotId = `${incoming.id}-conflict-${Date.now()}`;
                const snapshot: Handover = {
                  ...incoming,
                  id: snapshotId,
                  conflict_of_id: incoming.id,
                  conflict_resolved: false,
                };
                const { error: cErr } = await supabase.from('handovers').insert(snapshot);
                if (cErr) throw cErr;
                await cloudDb.handovers.put(snapshot);
                if (item.id != null) await cloudDb.sync_queue.delete(item.id);
                continue;
              }
            }

            // Patient version conflict check (stops silent last-write-wins!)
            if (item.entity_type === 'patient') {
              const incoming = item.payload as Patient;
              const { data: remote } = await supabase
                .from('patients')
                .select('*')
                .eq('id', incoming.id)
                .maybeSingle();

              if (
                remote &&
                typeof remote.version === 'number' &&
                remote.version >= incoming.version &&
                remote.updated_at !== incoming.updated_at
              ) {
                const existing = await getPatientConflicts();
                const filtered = existing.filter((c) => c.patient_id !== incoming.id);
                filtered.push({
                  patient_id: incoming.id,
                  remote: remote as Patient,
                  local: incoming,
                  detected_at: new Date().toISOString(),
                });
                await savePatientConflicts(filtered);
                if (item.id != null) await cloudDb.sync_queue.delete(item.id);
                continue;
              }
            }

            const { error } = await supabase.from(table).upsert(item.payload as Record<string, unknown>);
            if (error) throw error;
          }
        }

        if (item.id != null) await cloudDb.sync_queue.delete(item.id);
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'Sync failed';
        if (item.id != null) {
          await cloudDb.sync_queue.update(item.id, {
            attempts: item.attempts + 1,
            last_error: lastError,
          });
        }
      }
    }

    // 2. Pull fresh snapshots WITHOUT overwriting records still in sync_queue
    const pendingKeys = await getPendingEntityIds();

    const [
      profilesRes,
      patientsRes,
      protocolsRes,
      handoversRes,
      tasksRes,
      labsRes,
      reportsRes,
      photosRes,
      transfersRes,
      auditRes,
    ] = await Promise.all([
      supabase.from('profiles').select('*'),
      supabase.from('patients').select('*'),
      supabase.from('chemo_protocols').select('*'),
      supabase.from('handovers').select('*').order('created_at', { ascending: false }).limit(500),
      supabase.from('tasks').select('*').order('created_at', { ascending: false }).limit(500),
      supabase.from('lab_entries').select('*').order('report_date', { ascending: false }).limit(600),
      supabase.from('reports').select('*').order('report_date', { ascending: false }).limit(400),
      supabase.from('report_photos').select('*').order('created_at', { ascending: false }).limit(500),
      supabase.from('transfers').select('*').order('created_at', { ascending: false }).limit(300),
      supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(300),
    ]);

    const filterSafe = <T extends { id: string }>(type: SyncEntityType, rows: T[] | null): T[] =>
      (rows || []).filter((r) => canApplyRemoteRecord(type, r.id, pendingKeys));

    if (profilesRes.data) await cloudDb.profiles.bulkPut(profilesRes.data as Profile[]);
    const safePatients = filterSafe('patient', patientsRes.data as Patient[] | null);
    if (safePatients.length) await cloudDb.patients.bulkPut(safePatients);
    const safeProtocols = filterSafe('chemo_protocol', protocolsRes.data as ChemoProtocol[] | null);
    if (safeProtocols.length) await cloudDb.chemo_protocols.bulkPut(safeProtocols);
    const safeHandovers = filterSafe('handover', handoversRes.data as Handover[] | null);
    if (safeHandovers.length) await cloudDb.handovers.bulkPut(safeHandovers);
    const safeTasks = filterSafe('task', tasksRes.data as TaskItem[] | null);
    if (safeTasks.length) await cloudDb.tasks.bulkPut(safeTasks);
    const safeLabs = filterSafe('lab_entry', labsRes.data as LabEntry[] | null);
    if (safeLabs.length) await cloudDb.lab_entries.bulkPut(safeLabs);
    const safeReports = filterSafe('report', reportsRes.data as ClinicalReport[] | null);
    if (safeReports.length) await cloudDb.reports.bulkPut(safeReports);
    const safeTransfers = filterSafe('transfer', transfersRes.data as TransferLog[] | null);
    if (safeTransfers.length) await cloudDb.transfers.bulkPut(safeTransfers);
    const safeAudits = filterSafe('audit_log', auditRes.data as AuditLog[] | null);
    if (safeAudits.length) await cloudDb.audit_logs.bulkPut(safeAudits);

    if (photosRes.data) {
      for (const remotePhoto of photosRes.data as Array<Omit<ReportPhoto, 'uploaded'>>) {
        if (!canApplyRemoteRecord('report_photo', remotePhoto.id, pendingKeys)) continue;
        const local = await cloudDb.report_photos.get(remotePhoto.id);
        await cloudDb.report_photos.put({
          ...remotePhoto,
          local_blob: local?.local_blob ?? null,
          local_thumb_blob: local?.local_thumb_blob ?? null,
          uploaded: true,
        });
      }
    }

    const syncedAt = new Date().toISOString();
    await saveSettings({ last_sync_at: syncedAt });
    const counts = await getPendingQueueCount();
    return {
      pendingCount: counts.pending,
      failedCount: counts.failed,
      lastError,
      syncedAt,
    };
  } catch (err) {
    lastError = err instanceof Error ? err.message : 'Sync failed';
    const counts = await getPendingQueueCount();
    return { pendingCount: counts.pending, failedCount: counts.failed, lastError, syncedAt: null };
  } finally {
    isSyncing = false;
  }
}

export async function getSignedPhotoUrl(storagePath: string): Promise<string | null> {
  if (!supabase || !storagePath || !navigator.onLine) return null;
  const { data, error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .createSignedUrl(storagePath, 60 * 60);
  if (error || !data) return null;
  return data.signedUrl;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error || new Error('Blob read failed'));
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

/**
 * Exports a JSON backup from the active database.
 * When includePhotos=true, embeds compressed photo blobs as base64 data URLs.
 */
export async function exportBackupJson(options?: { includePhotos?: boolean }): Promise<void> {
  const includePhotos = Boolean(options?.includePhotos);
  const [patients, protocols, handovers, tasks, labs, reports, photos, transfers, audit] =
    await Promise.all([
      db.patients.toArray(),
      db.chemo_protocols.toArray(),
      db.handovers.toArray(),
      db.tasks.toArray(),
      db.lab_entries.toArray(),
      db.reports.toArray(),
      db.report_photos.toArray(),
      db.transfers.toArray(),
      db.audit_logs.toArray(),
    ]);

  const serializedPhotos = await Promise.all(
    photos.map(async ({ local_blob, local_thumb_blob, ...meta }) => ({
      ...meta,
      ...(includePhotos && local_blob ? { blob_data_url: await blobToDataUrl(local_blob) } : {}),
      ...(includePhotos && local_thumb_blob
        ? { thumb_data_url: await blobToDataUrl(local_thumb_blob) }
        : {}),
    }))
  );

  const payload = {
    app: 'OncShifts',
    backup_version: 2,
    includes_photos: includePhotos,
    exported_at: new Date().toISOString(),
    counts: {
      patients: patients.length,
      handovers: handovers.length,
      labs: labs.length,
      tasks: tasks.length,
      reports: reports.length,
      photos_metadata: photos.length,
    },
    data: {
      patients,
      chemo_protocols: protocols,
      handovers,
      tasks,
      lab_entries: labs,
      reports,
      report_photos: serializedPhotos,
      transfers,
      audit_logs: audit,
    },
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `oncshifts-backup-${includePhotos ? 'with-photos-' : ''}${dateStr}.json`;
  a.click();
  URL.revokeObjectURL(url);
  await saveSettings({ last_backup_at: new Date().toISOString() });
}

export interface BackupImportSummary {
  patients: number;
  handovers: number;
  labs: number;
  tasks: number;
  reports: number;
  photos: number;
  queuedForSync: number;
}

/**
 * Restores a JSON backup into the active database.
 * - Restores photo blobs when included in the backup.
 * - In Cloud mode, queues restored items for upload without overwriting newer cloud records.
 */
export async function importBackupJson(
  rawText: string
): Promise<{ ok: true; counts: BackupImportSummary } | { ok: false; error: string }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'File is not valid JSON.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Invalid backup file format.' };
  }
  const obj = parsed as { app?: string; data?: Record<string, unknown> };
  if (obj.app !== 'OncShifts' || !obj.data || typeof obj.data !== 'object') {
    return { ok: false, error: 'Not an OncShifts backup file.' };
  }

  const d = obj.data;
  const asArr = <T,>(k: string): T[] => (Array.isArray(d[k]) ? (d[k] as T[]) : []);

  const patients = asArr<Patient>('patients');
  const protocols = asArr<ChemoProtocol>('chemo_protocols');
  const handovers = asArr<Handover>('handovers');
  const tasks = asArr<TaskItem>('tasks');
  const labs = asArr<LabEntry>('lab_entries');
  const reports = asArr<ClinicalReport>('reports');
  const rawPhotos = asArr<
    ReportPhoto & { blob_data_url?: string; thumb_data_url?: string }
  >('report_photos');
  const transfers = asArr<TransferLog>('transfers');
  const auditLogs = asArr<AuditLog>('audit_logs');

  const photosToSave: ReportPhoto[] = [];
  for (const rp of rawPhotos) {
    const { blob_data_url, thumb_data_url, ...meta } = rp;
    const local_blob = blob_data_url ? await dataUrlToBlob(blob_data_url) : null;
    const local_thumb_blob = thumb_data_url ? await dataUrlToBlob(thumb_data_url) : null;
    photosToSave.push({
      ...meta,
      local_blob,
      local_thumb_blob,
      uploaded: Boolean(meta.storage_path) && !local_blob,
    });
  }

  await db.transaction(
    'rw',
    [
      db.patients,
      db.chemo_protocols,
      db.handovers,
      db.tasks,
      db.lab_entries,
      db.reports,
      db.report_photos,
      db.transfers,
      db.audit_logs,
    ],
    async () => {
      if (patients.length) await db.patients.bulkPut(patients);
      if (protocols.length) await db.chemo_protocols.bulkPut(protocols);
      if (handovers.length) await db.handovers.bulkPut(handovers);
      if (tasks.length) await db.tasks.bulkPut(tasks);
      if (labs.length) await db.lab_entries.bulkPut(labs);
      if (reports.length) await db.reports.bulkPut(reports);
      if (photosToSave.length) await db.report_photos.bulkPut(photosToSave);
      if (transfers.length) await db.transfers.bulkPut(transfers);
      if (auditLogs.length) await db.audit_logs.bulkPut(auditLogs);
    }
  );

  // Queue restored records for safe cloud upload (syncWithSupabase checks versions/base_updated_at)
  let queuedForSync = 0;
  for (const p of patients) {
    await queueMutation('patient', p.id, 'upsert', p);
    queuedForSync++;
  }
  for (const pr of protocols) {
    await queueMutation('chemo_protocol', pr.id, 'upsert', pr);
    queuedForSync++;
  }
  for (const h of handovers) {
    await queueMutation('handover', h.id, 'upsert', { ...h, base_updated_at: h.updated_at });
    queuedForSync++;
  }
  for (const t of tasks) {
    await queueMutation('task', t.id, 'upsert', t);
    queuedForSync++;
  }
  for (const l of labs) {
    await queueMutation('lab_entry', l.id, 'upsert', l);
    queuedForSync++;
  }
  for (const r of reports) {
    await queueMutation('report', r.id, 'upsert', r);
    queuedForSync++;
  }
  for (const ph of photosToSave) {
    if (!ph.uploaded && ph.local_blob) {
      await queueMutation('report_photo', ph.id, 'upload_photo', { id: ph.id });
      queuedForSync++;
    }
  }

  return {
    ok: true,
    counts: {
      patients: patients.length,
      handovers: handovers.length,
      labs: labs.length,
      tasks: tasks.length,
      reports: reports.length,
      photos: photosToSave.length,
      queuedForSync,
    },
  };
}
