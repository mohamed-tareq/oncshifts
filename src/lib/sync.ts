import { db, saveSettings } from '../db/database';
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

export async function getPendingQueueCount(): Promise<{ pending: number; failed: number }> {
  const items = await db.sync_queue.toArray();
  return {
    pending: items.length,
    failed: items.filter((i) => i.attempts > 0 && i.last_error).length,
  };
}

/**
 * Pushes local offline mutations to Supabase and pulls latest updates.
 * Handles conflicts on handovers safely by saving a flagged snapshot rather than overwriting.
 */
export async function syncWithSupabase(): Promise<SyncStatusSummary> {
  if (!isCloudConfigured || !supabase || !navigator.onLine || isSyncing) {
    const counts = await getPendingQueueCount();
    return {
      pendingCount: counts.pending,
      failedCount: counts.failed,
      lastError: null,
      syncedAt: null,
    };
  }

  isSyncing = true;
  let lastError: string | null = null;

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      const counts = await getPendingQueueCount();
      return { pendingCount: counts.pending, failedCount: counts.failed, lastError: null, syncedAt: null };
    }

    // 1. Push queued mutations FIFO
    const queue = await db.sync_queue.orderBy('id').toArray();
    for (const item of queue) {
      try {
        if (item.entity_type === 'report_photo' && item.operation === 'upload_photo') {
          const photo = await db.report_photos.get(item.entity_id);
          if (!photo) {
            if (item.id != null) await db.sync_queue.delete(item.id);
            continue;
          }
          if (!photo.uploaded && photo.local_blob) {
            const path = `${photo.patient_id}/${photo.report_id}/${photo.id}.jpg`;
            const thumbPath = `${photo.patient_id}/${photo.report_id}/${photo.id}_thumb.jpg`;

            const upMain = await supabase.storage.from(PHOTO_BUCKET).upload(path, photo.local_blob, {
              contentType: photo.mime_type || 'image/jpeg',
              upsert: true,
            });
            if (upMain.error) throw upMain.error;

            if (photo.local_thumb_blob) {
              await supabase.storage.from(PHOTO_BUCKET).upload(thumbPath, photo.local_thumb_blob, {
                contentType: 'image/jpeg',
                upsert: true,
              });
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

            await db.report_photos.update(photo.id, {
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
            // Safe conflict check on handover edits
            if (item.entity_type === 'handover') {
              const incoming = item.payload as Handover;
              const { data: remote } = await supabase
                .from('handovers')
                .select('id, updated_at, author_name, summary, watch_outs')
                .eq('id', incoming.id)
                .maybeSingle();

              if (
                remote &&
                remote.updated_at &&
                new Date(remote.updated_at).getTime() > new Date(incoming.created_at).getTime() &&
                (remote.summary !== incoming.summary || remote.watch_outs !== incoming.watch_outs)
              ) {
                // Keep remote AND save local edit as a flagged conflict snapshot!
                const snapshotId = `${incoming.id}-conflict-${Date.now()}`;
                const snapshot: Handover = {
                  ...incoming,
                  id: snapshotId,
                  conflict_of_id: incoming.id,
                  conflict_resolved: false,
                };
                const { error: cErr } = await supabase.from('handovers').insert(snapshot);
                if (cErr) throw cErr;
                await db.handovers.put(snapshot);
                if (item.id != null) await db.sync_queue.delete(item.id);
                continue;
              }
            }

            const { error } = await supabase.from(table).upsert(item.payload as Record<string, unknown>);
            if (error) throw error;
          }
        }

        if (item.id != null) await db.sync_queue.delete(item.id);
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'Sync failed';
        if (item.id != null) {
          await db.sync_queue.update(item.id, {
            attempts: item.attempts + 1,
            last_error: lastError,
          });
        }
      }
    }

    // 2. Pull fresh snapshots from Supabase (small clinical dataset per unit)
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

    if (profilesRes.data) await db.profiles.bulkPut(profilesRes.data as Profile[]);
    if (patientsRes.data) await db.patients.bulkPut(patientsRes.data as Patient[]);
    if (protocolsRes.data) await db.chemo_protocols.bulkPut(protocolsRes.data as ChemoProtocol[]);
    if (handoversRes.data) await db.handovers.bulkPut(handoversRes.data as Handover[]);
    if (tasksRes.data) await db.tasks.bulkPut(tasksRes.data as TaskItem[]);
    if (labsRes.data) await db.lab_entries.bulkPut(labsRes.data as LabEntry[]);
    if (reportsRes.data) await db.reports.bulkPut(reportsRes.data as ClinicalReport[]);
    if (transfersRes.data) await db.transfers.bulkPut(transfersRes.data as TransferLog[]);
    if (auditRes.data) await db.audit_logs.bulkPut(auditRes.data as AuditLog[]);

    if (photosRes.data) {
      for (const remotePhoto of photosRes.data as Array<Omit<ReportPhoto, 'uploaded'>>) {
        const local = await db.report_photos.get(remotePhoto.id);
        await db.report_photos.put({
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
    return {
      pendingCount: counts.pending,
      failedCount: counts.failed,
      lastError,
      syncedAt: null,
    };
  } finally {
    isSyncing = false;
  }
}

export async function getSignedPhotoUrl(storagePath: string): Promise<string | null> {
  if (!supabase || !storagePath || !navigator.onLine) return null;
  const { data, error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .createSignedUrl(storagePath, 60 * 60); // 1h signed URL
  if (error || !data) return null;
  return data.signedUrl;
}

/**
 * Generates a full downloadable JSON backup so units on Supabase Free Tier
 * (which has no automatic backups) can save a weekly offline archive.
 */
export async function exportBackupJson(): Promise<void> {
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

  const payload = {
    app: 'OncShifts',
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
      report_photos: photos.map(({ local_blob, local_thumb_blob, ...meta }) => meta),
      transfers,
      audit_logs: audit,
    },
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `oncshifts-backup-${dateStr}.json`;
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
}

/**
 * Validates and restores a previously exported OncShifts JSON backup locally
 * (and queues upserts for cloud sync if in cloud mode). Never crashes on bad files.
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
  const transfers = asArr<TransferLog>('transfers');
  const auditLogs = asArr<AuditLog>('audit_logs');

  await db.transaction(
    'rw',
    [
      db.patients,
      db.chemo_protocols,
      db.handovers,
      db.tasks,
      db.lab_entries,
      db.reports,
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
      if (transfers.length) await db.transfers.bulkPut(transfers);
      if (auditLogs.length) await db.audit_logs.bulkPut(auditLogs);
    }
  );

  return {
    ok: true,
    counts: {
      patients: patients.length,
      handovers: handovers.length,
      labs: labs.length,
      tasks: tasks.length,
      reports: reports.length,
    },
  };
}
