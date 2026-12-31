import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { I18nProvider } from '../i18n/I18nContext';
import {
  clearClinicalData,
  clearCloudDataOnSignOut,
  cloudDb,
  db,
  DEFAULT_SETTINGS,
  getSettings,
  queueMutation,
  saveSettings,
  setActiveDbMode,
} from '../db/database';
import { DEMO_PROFILES, seedDemoDataIfEmpty } from '../db/seed';
import { calcANC, formatShiftLabel, makeId, todayISO } from '../lib/dates';
import { isCloudConfigured, supabase, usernameToEmail } from '../lib/supabase';
import { getPendingQueueCount, syncWithSupabase } from '../lib/sync';
import type {
  AppSettings,
  AuditLog,
  ChemoProtocol,
  ClinicalReport,
  Handover,
  LabEntry,
  LabSourceType,
  LabValues,
  OcrStatus,
  Patient,
  Profile,
  ReportPhoto,
  ReportType,
  Severity,
  SubUnit,
  TaskItem,
  TaskPriority,
  TransferLog,
  UrgentFlag,
  UserRole,
} from '../types/clinical';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

export interface PendingPhotoDraft {
  blob: Blob;
  thumbBlob: Blob;
  mimeType: string;
  sizeBytes: number;
  ocrStatus: OcrStatus;
  ocrText?: string;
}

export interface AppContextValue {
  ready: boolean;
  user: Profile | null;
  profiles: Profile[];
  settings: AppSettings;
  online: boolean;
  syncing: boolean;
  pendingSync: number;
  failedSync: number;
  lastSyncError: string | null;
  patients: Patient[];
  protocols: ChemoProtocol[];
  handovers: Handover[];
  tasks: TaskItem[];
  labs: LabEntry[];
  reports: ClinicalReport[];
  photos: ReportPhoto[];
  transfers: TransferLog[];
  auditLogs: AuditLog[];
  toasts: ToastMessage[];
  canEdit: boolean;
  isAdmin: boolean;
  cloudConfigured: boolean;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  refreshAll: () => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  loginCloud: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  enterDemoMode: (profileId?: string) => Promise<void>;
  switchDemoUser: (profileId: string) => Promise<void>;
  logout: () => Promise<{ blocked?: boolean; pendingCount?: number }>;
  forceLogout: () => Promise<void>;
  triggerSync: () => Promise<void>;
  // Clinical actions
  createPatient: (input: {
    mrn: string;
    short_name: string;
    age_label: string;
    sex: 'M' | 'F';
    diagnosis: string;
    sub_unit: SubUnit;
    phone: string;
    address: string;
    severity: Severity;
    blood_group: string;
    allergies: string;
    flags: UrgentFlag[];
    transfusion_thresholds: string;
    basic_history?: string;
    weight_kg: number | null;
    bsa: number | null;
    protocol_name?: string;
    cycle_number?: number;
    cycle_start_date?: string;
    initial_summary?: string;
    initial_watch_outs?: string;
  }) => Promise<Patient>;
  updatePatient: (id: string, patch: Partial<Patient>, auditSummary: string) => Promise<void>;
  transferPatient: (id: string, toUnit: SubUnit, reason: string) => Promise<void>;
  toggleDischarge: (id: string, dischargeNote?: string) => Promise<void>;
  saveProtocol: (input: {
    patient_id: string;
    protocol_name: string;
    cycle_number: number;
    cycle_start_date: string;
    next_due_date: string;
    notes: string;
  }) => Promise<void>;
  createHandover: (input: {
    patient_id: string;
    shift_date: string;
    severity: Severity;
    summary: string;
    watch_outs: string;
    copied_from_id?: string | null;
    carryForwardTasks?: boolean;
  }) => Promise<Handover>;
  updateHandover: (
    handoverId: string,
    patch: { shift_date: string; severity: Severity; summary: string; watch_outs: string }
  ) => Promise<void>;
  deleteHandover: (handoverId: string) => Promise<void>;
  resolveConflict: (conflictHandoverId: string, keepConflict: boolean) => Promise<void>;
  addTask: (input: {
    patient_id: string;
    title: string;
    owner_name: string;
    priority: TaskPriority;
    due_shift_date: string;
    carried_over?: boolean;
  }) => Promise<TaskItem>;
  toggleTask: (taskId: string) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;
  addLabAndOrReport: (input: {
    patient_id: string;
    source_type: LabSourceType;
    center_name: string;
    report_date: string;
    report_type?: ReportType;
    title?: string;
    notes: string;
    labValues?: LabValues;
    photos?: PendingPhotoDraft[];
  }) => Promise<void>;
  // Admin user management
  adminCreateUser: (input: {
    username: string;
    display_name: string;
    password: string;
    role: UserRole;
  }) => Promise<{ ok: boolean; error?: string }>;
  adminToggleUserActive: (profileId: string) => Promise<{ ok: boolean; error?: string }>;
  resetDemoData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<Profile | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [online, setOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncing, setSyncing] = useState(false);
  const [pendingSync, setPendingSync] = useState(0);
  const [failedSync, setFailedSync] = useState(0);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);

  const [patients, setPatients] = useState<Patient[]>([]);
  const [protocols, setProtocols] = useState<ChemoProtocol[]>([]);
  const [handovers, setHandovers] = useState<Handover[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [labs, setLabs] = useState<LabEntry[]>([]);
  const [reports, setReports] = useState<ClinicalReport[]>([]);
  const [photos, setPhotos] = useState<ReportPhoto[]>([]);
  const [transfers, setTransfers] = useState<TransferLog[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = makeId();
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshAll = useCallback(async () => {
    const [pr, pt, cp, ho, tk, lb, rp, ph, tr, au, s, q] = await Promise.all([
      db.profiles.toArray(),
      db.patients.toArray(),
      db.chemo_protocols.toArray(),
      db.handovers.orderBy('created_at').reverse().toArray(),
      db.tasks.orderBy('due_shift_date').toArray(),
      db.lab_entries.orderBy('report_date').reverse().toArray(),
      db.reports.orderBy('report_date').reverse().toArray(),
      db.report_photos.orderBy('created_at').reverse().toArray(),
      db.transfers.orderBy('created_at').reverse().toArray(),
      db.audit_logs.orderBy('created_at').reverse().toArray(),
      getSettings(),
      getPendingQueueCount(),
    ]);

    setProfiles(pr);
    setPatients(pt.filter((p) => !p.deleted_at));
    setProtocols(cp);
    setHandovers(ho.filter((h) => !h.deleted_at));
    setTasks(tk.filter((t) => !t.deleted_at));
    setLabs(lb.filter((l) => !l.deleted_at));
    setReports(rp.filter((r) => !r.deleted_at));
    setPhotos(ph.filter((p) => !p.deleted_at));
    setTransfers(tr);
    setAuditLogs(au);
    setSettings(s);
    setPendingSync(q.pending);
    setFailedSync(q.failed);
  }, []);

  // Apply theme (system / light / dark) + language (en / ar RTL) & mirror to localStorage for zero-flash paint
  useEffect(() => {
    const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    const applyAppearance = () => {
      const theme = settings.theme || (settings.dark_mode ? 'dark' : 'system');
      const lang = settings.lang === 'ar' ? 'ar' : 'en';
      const resolvedDark = theme === 'dark' || (theme === 'system' && Boolean(mq?.matches));
      const root = document.documentElement;
      root.classList.toggle('dark', resolvedDark);
      root.setAttribute('lang', lang);
      root.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
      try {
        localStorage.setItem('oncshifts_theme', theme);
        localStorage.setItem('oncshifts_lang', lang);
      } catch {
        // storage unavailable
      }
    };
    applyAppearance();
    mq?.addEventListener?.('change', applyAppearance);
    return () => mq?.removeEventListener?.('change', applyAppearance);
  }, [settings.dark_mode, settings.lang, settings.theme]);

  const triggerSync = useCallback(async () => {
    const s = await getSettings();
    if (s.mode !== 'cloud' || !isCloudConfigured || !navigator.onLine) return;
    setSyncing(true);
    try {
      const res = await syncWithSupabase();
      if (res.deactivated) {
        await supabase?.auth.signOut().catch(() => undefined);
        await clearCloudDataOnSignOut();
        setUser(null);
        await refreshAll();
        notify('Account deactivated by admin. Local cloud data cleared.', 'error');
        return;
      }
      setPendingSync(res.pendingCount);
      setFailedSync(res.failedCount);
      setLastSyncError(res.lastError);
      await refreshAll();
      if (res.lastError) notify(`Sync issue: ${res.lastError}`, 'warning');
    } finally {
      setSyncing(false);
    }
  }, [notify, refreshAll]);

  // Initial load
  useEffect(() => {
    (async () => {
      try {
        const s = await getSettings();
        setActiveDbMode(s.mode);
        setSettings(s);

        const savedSession = await cloudDb.kv.get('active_user');
        if (s.mode === 'demo' && savedSession?.value) {
          await seedDemoDataIfEmpty();
          setUser(savedSession.value as Profile);
        } else if (s.mode === 'cloud' && isCloudConfigured && supabase) {
          const { data } = await supabase.auth.getSession();
          if (data.session) {
            if (savedSession?.value) {
              setUser(savedSession.value as Profile);
            } else {
              const { data: prof } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', data.session.user.id)
                .maybeSingle();
              if (prof && prof.active) {
                setUser(prof as Profile);
                await cloudDb.kv.put({ key: 'active_user', value: prof });
              }
            }
          } else {
            await clearCloudDataOnSignOut();
          }
        }
        await refreshAll();
      } finally {
        setReady(true);
      }
    })();
  }, [refreshAll]);

  // Listen for online/offline & auto-sync on reconnect
  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      notify('Back online — syncing changes…', 'success');
      void triggerSync();
    };
    const onOffline = () => {
      setOnline(false);
      notify('Offline mode — changes save safely on this phone.', 'warning');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [notify, triggerSync]);

  // Periodic background sync when online in cloud mode
  useEffect(() => {
    if (!user || settings.mode !== 'cloud' || !isCloudConfigured) return;
    void triggerSync();
    const timer = window.setInterval(() => {
      if (navigator.onLine) void triggerSync();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [settings.mode, triggerSync, user]);

  const updateSettings = useCallback(async (partial: Partial<AppSettings>) => {
    const next = await saveSettings(partial);
    setSettings(next);
  }, []);

  const recordAudit = useCallback(
    async (
      patient_id: string | null,
      entity_type: AuditLog['entity_type'],
      entity_id: string,
      action: string,
      summary: string
    ) => {
      if (!user) return;
      const entry: AuditLog = {
        id: makeId(),
        patient_id,
        entity_type,
        entity_id,
        action,
        summary,
        actor_id: user.id,
        actor_name: user.display_name,
        created_at: new Date().toISOString(),
      };
      await db.audit_logs.put(entry);
      await queueMutation('audit_log', entry.id, 'upsert', entry);
    },
    [user]
  );

  const rememberCenter = useCallback(
    async (center: string) => {
      const clean = center.trim();
      if (!clean) return;
      const s = await getSettings();
      const next = [clean, ...s.recent_centers.filter((c) => c.toLowerCase() !== clean.toLowerCase())].slice(0, 12);
      await saveSettings({ recent_centers: next });
      setSettings((prev) => ({ ...prev, recent_centers: next }));
    },
    []
  );

  const enterDemoMode = useCallback(
    async (profileId = 'demo-res-1') => {
      setActiveDbMode('demo');
      await seedDemoDataIfEmpty();
      const profile = DEMO_PROFILES.find((p) => p.id === profileId) || DEMO_PROFILES[1];
      await saveSettings({ mode: 'demo' });
      await cloudDb.kv.put({ key: 'active_user', value: profile });
      setUser(profile);
      await refreshAll();
      notify(`Signed in (Demo Mode) as ${profile.display_name}`, 'info');
    },
    [notify, refreshAll]
  );

  const switchDemoUser = useCallback(
    async (profileId: string) => {
      const profile = profiles.find((p) => p.id === profileId) || DEMO_PROFILES.find((p) => p.id === profileId);
      if (!profile) return;
      await cloudDb.kv.put({ key: 'active_user', value: profile });
      setUser(profile);
      notify(`Switched to ${profile.display_name}`, 'info');
    },
    [notify, profiles]
  );

  const loginCloud = useCallback(
    async (username: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      if (!isCloudConfigured || !supabase) {
        return { ok: false, error: 'Supabase is not configured yet. Use Demo Mode or add env keys.' };
      }
      if (!navigator.onLine) {
        return { ok: false, error: 'Internet connection is required for first sign-in.' };
      }
      const email = usernameToEmail(username);
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.user) {
        return { ok: false, error: error?.message || 'Invalid username or password.' };
      }
      const { data: prof, error: pErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .maybeSingle();

      if (pErr || !prof) {
        await supabase.auth.signOut();
        return { ok: false, error: 'Account profile not found. Ask unit admin to activate your account.' };
      }
      if (!prof.active) {
        await supabase.auth.signOut();
        return { ok: false, error: 'This account has been deactivated by the unit admin.' };
      }

      // Switch to isolated Cloud IndexedDB (never touches Demo database!)
      setActiveDbMode('cloud');
      await saveSettings({ mode: 'cloud' });
      await cloudDb.kv.put({ key: 'active_user', value: prof });
      setUser(prof as Profile);
      await triggerSync();
      await refreshAll();
      notify(`Welcome, ${prof.display_name}`, 'success');
      return { ok: true };
    },
    [notify, refreshAll, triggerSync]
  );

  const forceLogout = useCallback(async () => {
    if (settings.mode === 'cloud') {
      if (supabase) await supabase.auth.signOut().catch(() => undefined);
      await clearCloudDataOnSignOut();
      setActiveDbMode('demo');
      setPatients([]);
      setHandovers([]);
      setTasks([]);
      setLabs([]);
      setReports([]);
      setPhotos([]);
      setTransfers([]);
      setAuditLogs([]);
    } else {
      await cloudDb.kv.delete('active_user');
    }
    setUser(null);
    notify('Signed out & cleared session data.', 'info');
  }, [notify, settings.mode]);

  const logout = useCallback(async () => {
    const counts = await getPendingQueueCount();
    if (settings.mode === 'cloud' && counts.pending > 0) {
      return { blocked: true, pendingCount: counts.pending };
    }
    await forceLogout();
    return { blocked: false };
  }, [forceLogout, settings.mode]);

  const createPatient: AppContextValue['createPatient'] = useCallback(
    async (input) => {
      if (!user) throw new Error('Not signed in');
      const now = new Date().toISOString();
      const patient: Patient = {
        id: makeId(),
        mrn: input.mrn.trim(),
        short_name: input.short_name.trim(),
        age_label: input.age_label.trim(),
        sex: input.sex,
        diagnosis: input.diagnosis.trim(),
        sub_unit: input.sub_unit,
        phone: input.phone.trim(),
        address: input.address.trim(),
        status: 'active',
        severity: input.severity,
        blood_group: input.blood_group || 'Pending',
        allergies: input.allergies.trim() || 'None known',
        flags: input.flags,
        transfusion_thresholds: input.transfusion_thresholds.trim() || 'Standard (Hb < 7, Plt < 10)',
        basic_history: input.basic_history?.trim() || '',
        weight_kg: input.weight_kg,
        bsa: input.bsa,
        version: 1,
        updated_by: user.id,
        updated_by_name: user.display_name,
        updated_at: now,
        created_at: now,
      };
      await db.patients.put(patient);
      await queueMutation('patient', patient.id, 'upsert', patient);

      if (input.protocol_name?.trim()) {
        const protocol: ChemoProtocol = {
          id: makeId(),
          patient_id: patient.id,
          protocol_name: input.protocol_name.trim(),
          cycle_number: input.cycle_number || 1,
          cycle_start_date: input.cycle_start_date || todayISO(),
          next_due_date: '',
          notes: '',
          active: true,
          updated_at: now,
        };
        await db.chemo_protocols.put(protocol);
        await queueMutation('chemo_protocol', protocol.id, 'upsert', protocol);
      }

      if (input.initial_summary?.trim() || input.initial_watch_outs?.trim()) {
        const shiftDate = todayISO();
        const ho: Handover = {
          id: makeId(),
          patient_id: patient.id,
          shift_date: shiftDate,
          shift_label: formatShiftLabel(shiftDate),
          severity: patient.severity,
          summary: (input.initial_summary || '').trim(),
          watch_outs: (input.initial_watch_outs || '').trim(),
          copied_from_id: null,
          conflict_of_id: null,
          conflict_resolved: true,
          author_id: user.id,
          author_name: user.display_name,
          created_at: now,
          updated_at: now,
        };
        await db.handovers.put(ho);
        await queueMutation('handover', ho.id, 'upsert', ho);
      }

      await recordAudit(patient.id, 'patient', patient.id, 'created', `Admitted to ${input.sub_unit.toUpperCase()}`);
      await refreshAll();
      void triggerSync();
      notify(`${patient.short_name} added`, 'success');
      return patient;
    },
    [notify, recordAudit, refreshAll, triggerSync, user]
  );

  const updatePatient: AppContextValue['updatePatient'] = useCallback(
    async (id, patch, auditSummary) => {
      if (!user) return;
      const existing = await db.patients.get(id);
      if (!existing) return;
      const next: Patient = {
        ...existing,
        ...patch,
        version: existing.version + 1,
        updated_by: user.id,
        updated_by_name: user.display_name,
        updated_at: new Date().toISOString(),
      };
      await db.patients.put(next);
      await queueMutation('patient', next.id, 'upsert', next);
      await recordAudit(id, 'patient', id, 'updated', auditSummary);
      await refreshAll();
      void triggerSync();
    },
    [recordAudit, refreshAll, triggerSync, user]
  );

  const transferPatient: AppContextValue['transferPatient'] = useCallback(
    async (id, toUnit, reason) => {
      if (!user) return;
      const existing = await db.patients.get(id);
      if (!existing) return;
      const now = new Date().toISOString();
      const log: TransferLog = {
        id: makeId(),
        patient_id: id,
        from_unit: existing.sub_unit,
        to_unit: toUnit,
        reason: reason.trim() || 'Unit transfer',
        actor_name: user.display_name,
        created_at: now,
      };
      await db.transfers.put(log);
      await queueMutation('transfer', log.id, 'upsert', log);
      await updatePatient(
        id,
        { sub_unit: toUnit },
        `Transferred ${existing.sub_unit.toUpperCase()} → ${toUnit.toUpperCase()}${reason ? `: ${reason}` : ''}`
      );
      notify(`Transferred to ${toUnit.toUpperCase()}`, 'success');
    },
    [notify, updatePatient, user]
  );

  const toggleDischarge: AppContextValue['toggleDischarge'] = useCallback(
    async (id, dischargeNote) => {
      const existing = await db.patients.get(id);
      if (!existing) return;
      if (existing.status === 'active') {
        await updatePatient(
          id,
          { status: 'discharged', discharge_note: dischargeNote?.trim() || 'Discharged' },
          `Discharged${dischargeNote ? `: ${dischargeNote}` : ''}`
        );
        notify(`${existing.short_name} moved to History`, 'info');
      } else {
        await updatePatient(
          id,
          { status: 'active' },
          'Re-admitted from History'
        );
        notify(`${existing.short_name} re-admitted`, 'success');
      }
    },
    [notify, updatePatient]
  );

  const saveProtocol: AppContextValue['saveProtocol'] = useCallback(
    async (input) => {
      const now = new Date().toISOString();
      const oldList = await db.chemo_protocols.where('patient_id').equals(input.patient_id).toArray();
      const current = oldList.find((p) => p.active);
      const record: ChemoProtocol = {
        id: current ? current.id : makeId(),
        patient_id: input.patient_id,
        protocol_name: input.protocol_name.trim(),
        cycle_number: input.cycle_number,
        cycle_start_date: input.cycle_start_date,
        next_due_date: input.next_due_date,
        notes: input.notes.trim(),
        active: true,
        updated_at: now,
      };
      await db.chemo_protocols.put(record);
      await queueMutation('chemo_protocol', record.id, 'upsert', record);
      await recordAudit(
        input.patient_id,
        'chemo_protocol',
        record.id,
        current ? 'updated' : 'created',
        `Chemo: ${record.protocol_name} (Cycle ${record.cycle_number})`
      );
      await refreshAll();
      void triggerSync();
      notify('Chemo protocol saved', 'success');
    },
    [notify, recordAudit, refreshAll, triggerSync]
  );

  const createHandover: AppContextValue['createHandover'] = useCallback(
    async (input) => {
      if (!user) throw new Error('Not signed in');
      const now = new Date().toISOString();
      const ho: Handover = {
        id: makeId(),
        patient_id: input.patient_id,
        shift_date: input.shift_date,
        shift_label: formatShiftLabel(input.shift_date),
        severity: input.severity,
        summary: input.summary.trim(),
        watch_outs: input.watch_outs.trim(),
        copied_from_id: input.copied_from_id || null,
        conflict_of_id: null,
        conflict_resolved: true,
        author_id: user.id,
        author_name: user.display_name,
        created_at: now,
        updated_at: now,
      };
      await db.handovers.put(ho);
      await queueMutation('handover', ho.id, 'upsert', ho);

      // Keep patient's headline severity in sync with latest handover
      const existingPt = await db.patients.get(input.patient_id);
      if (existingPt) {
        const nextPt: Patient = {
          ...existingPt,
          severity: input.severity,
          version: existingPt.version + 1,
          updated_by: user.id,
          updated_by_name: user.display_name,
          updated_at: now,
        };
        await db.patients.put(nextPt);
        await queueMutation('patient', nextPt.id, 'upsert', nextPt);
      }

      if (input.carryForwardTasks) {
        const openTasks = (await db.tasks.where('patient_id').equals(input.patient_id).toArray()).filter(
          (t) => !t.is_done && t.due_shift_date < input.shift_date
        );
        for (const t of openTasks) {
          const updated: TaskItem = {
            ...t,
            due_shift_date: input.shift_date,
            carried_over: true,
            updated_at: now,
          };
          await db.tasks.put(updated);
          await queueMutation('task', updated.id, 'upsert', updated);
        }
      }

      await recordAudit(
        input.patient_id,
        'handover',
        ho.id,
        'created',
        `Saved ${ho.shift_label} handover (${input.severity})`
      );
      await refreshAll();
      void triggerSync();
      notify('Handover saved', 'success');
      return ho;
    },
    [notify, recordAudit, refreshAll, triggerSync, user]
  );

  const updateHandover: AppContextValue['updateHandover'] = useCallback(
    async (handoverId, patch) => {
      if (!user) return;
      const existing = await db.handovers.get(handoverId);
      if (!existing) return;
      const now = new Date().toISOString();
      const updated: Handover = {
        ...existing,
        shift_date: patch.shift_date,
        shift_label: formatShiftLabel(patch.shift_date),
        severity: patch.severity,
        summary: patch.summary.trim(),
        watch_outs: patch.watch_outs.trim(),
        base_updated_at: existing.updated_at,
        updated_at: now,
      };
      await db.handovers.put(updated);
      await queueMutation('handover', updated.id, 'upsert', updated);

      // If this is the most recent handover, sync patient's headline severity
      const allForPt = (await db.handovers.where('patient_id').equals(existing.patient_id).toArray())
        .filter((h) => !h.conflict_of_id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      if (allForPt[0]?.id === updated.id) {
        const pt = await db.patients.get(existing.patient_id);
        if (pt) {
          const nextPt: Patient = {
            ...pt,
            severity: patch.severity,
            version: pt.version + 1,
            updated_by: user.id,
            updated_by_name: user.display_name,
            updated_at: now,
          };
          await db.patients.put(nextPt);
          await queueMutation('patient', nextPt.id, 'upsert', nextPt);
        }
      }

      await recordAudit(
        existing.patient_id,
        'handover',
        updated.id,
        'updated',
        `Edited ${updated.shift_label} handover (${patch.severity})`
      );
      await refreshAll();
      void triggerSync();
      notify('Handover updated', 'success');
    },
    [notify, recordAudit, refreshAll, triggerSync, user]
  );

  const deleteHandover: AppContextValue['deleteHandover'] = useCallback(
    async (handoverId) => {
      if (!user) return;
      const existing = await db.handovers.get(handoverId);
      if (!existing) return;
      const now = new Date().toISOString();
      // Soft-delete tombstone so deletion propagates cleanly to offline phones
      const tombstone: Handover = { ...existing, deleted_at: now, updated_at: now };
      await db.handovers.put(tombstone);
      await queueMutation('handover', handoverId, 'upsert', tombstone);

      // Update patient's headline severity to the next latest remaining handover
      const remaining = (await db.handovers.where('patient_id').equals(existing.patient_id).toArray())
        .filter((h) => !h.conflict_of_id && !h.deleted_at)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      if (remaining[0]) {
        const pt = await db.patients.get(existing.patient_id);
        if (pt && pt.severity !== remaining[0].severity) {
          const nextPt: Patient = {
            ...pt,
            severity: remaining[0].severity,
            version: pt.version + 1,
            updated_by: user.id,
            updated_by_name: user.display_name,
            updated_at: new Date().toISOString(),
          };
          await db.patients.put(nextPt);
          await queueMutation('patient', nextPt.id, 'upsert', nextPt);
        }
      }

      await recordAudit(
        existing.patient_id,
        'handover',
        handoverId,
        'deleted',
        `Deleted ${existing.shift_label} handover`
      );
      await refreshAll();
      void triggerSync();
      notify('Handover deleted', 'info');
    },
    [notify, recordAudit, refreshAll, triggerSync, user]
  );

  const resolveConflict: AppContextValue['resolveConflict'] = useCallback(
    async (conflictHandoverId, keepConflict) => {
      const c = await db.handovers.get(conflictHandoverId);
      if (!c) return;
      const updatedConflict: Handover = { ...c, conflict_resolved: true, updated_at: new Date().toISOString() };
      await db.handovers.put(updatedConflict);
      await queueMutation('handover', updatedConflict.id, 'upsert', updatedConflict);

      if (keepConflict && c.conflict_of_id) {
        const orig = await db.handovers.get(c.conflict_of_id);
        if (orig) {
          const nextOrig: Handover = {
            ...orig,
            summary: c.summary,
            watch_outs: c.watch_outs,
            severity: c.severity,
            updated_at: new Date().toISOString(),
          };
          await db.handovers.put(nextOrig);
          await queueMutation('handover', nextOrig.id, 'upsert', nextOrig);
        }
      }
      await refreshAll();
      notify(keepConflict ? 'Kept your offline version' : 'Kept latest synced version', 'success');
    },
    [notify, refreshAll]
  );

  const addTask: AppContextValue['addTask'] = useCallback(
    async (input) => {
      if (!user) throw new Error('Not signed in');
      const now = new Date().toISOString();
      const task: TaskItem = {
        id: makeId(),
        patient_id: input.patient_id,
        title: input.title.trim(),
        owner_name: input.owner_name.trim() || user.display_name,
        priority: input.priority,
        due_shift_date: input.due_shift_date,
        is_done: false,
        carried_over: Boolean(input.carried_over),
        done_by: null,
        done_at: null,
        created_by: user.display_name,
        created_at: now,
        updated_at: now,
      };
      await db.tasks.put(task);
      await queueMutation('task', task.id, 'upsert', task);
      await recordAudit(input.patient_id, 'task', task.id, 'created', `Task: ${task.title}`);
      await refreshAll();
      void triggerSync();
      notify('Task added', 'success');
      return task;
    },
    [notify, recordAudit, refreshAll, triggerSync, user]
  );

  const toggleTask: AppContextValue['toggleTask'] = useCallback(
    async (taskId) => {
      if (!user) return;
      const t = await db.tasks.get(taskId);
      if (!t) return;
      const now = new Date().toISOString();
      const next: TaskItem = {
        ...t,
        is_done: !t.is_done,
        done_by: !t.is_done ? user.display_name : null,
        done_at: !t.is_done ? now : null,
        updated_at: now,
      };
      await db.tasks.put(next);
      await queueMutation('task', next.id, 'upsert', next);
      await refreshAll();
      void triggerSync();
    },
    [refreshAll, triggerSync, user]
  );

  const deleteTask: AppContextValue['deleteTask'] = useCallback(
    async (taskId) => {
      const existing = await db.tasks.get(taskId);
      if (!existing) return;
      const now = new Date().toISOString();
      // Soft-delete tombstone so deletion propagates cleanly to offline phones
      const tombstone: TaskItem = { ...existing, deleted_at: now, updated_at: now };
      await db.tasks.put(tombstone);
      await queueMutation('task', taskId, 'upsert', tombstone);
      await refreshAll();
      void triggerSync();
    },
    [refreshAll, triggerSync]
  );

  const addLabAndOrReport: AppContextValue['addLabAndOrReport'] = useCallback(
    async (input) => {
      if (!user) return;
      const now = new Date().toISOString();
      let reportId: string | null = null;
      const center = input.center_name.trim() || (input.source_type === 'in_house' ? 'In-house Lab' : 'Outside Center');
      if (input.source_type === 'outside') await rememberCenter(center);

      const hasPhotos = Boolean(input.photos && input.photos.length > 0);
      if (hasPhotos || (input.report_type && input.title?.trim())) {
        reportId = makeId();
        const report: ClinicalReport = {
          id: reportId,
          patient_id: input.patient_id,
          report_type: input.report_type || 'lab',
          source_type: input.source_type,
          center_name: center,
          report_date: input.report_date,
          title:
            input.title?.trim() ||
            (input.report_type === 'imaging'
              ? 'Imaging Report'
              : input.report_type === 'echo_us'
                ? 'Echo / Ultrasound'
                : input.report_type === 'path_flow'
                  ? 'Pathology / Flow'
                  : 'Lab Sheet'),
          notes: input.notes.trim(),
          created_by: user.display_name,
          created_at: now,
        };
        await db.reports.put(report);
        await queueMutation('report', report.id, 'upsert', report);

        if (input.photos) {
          for (let i = 0; i < input.photos.length; i++) {
            const p = input.photos[i];
            const photo: ReportPhoto = {
              id: makeId(),
              report_id: reportId,
              patient_id: input.patient_id,
              storage_path: null,
              thumb_path: null,
              local_blob: p.blob,
              local_thumb_blob: p.thumbBlob,
              ocr_status: p.ocrStatus,
              ocr_text: p.ocrText,
              page_order: i,
              size_bytes: p.sizeBytes,
              mime_type: p.mimeType,
              uploaded: false,
              created_at: now,
            };
            await db.report_photos.put(photo);
            await queueMutation('report_photo', photo.id, 'upload_photo', { id: photo.id });
          }
        }
      }

      const vals = input.labValues || {};
      const hasAnyLabNumber = Object.values(vals).some((v) => v != null && !Number.isNaN(v));
      if (hasAnyLabNumber) {
        const computedAnc = vals.anc != null ? vals.anc : calcANC(vals.wbc, vals.neut_pct);
        const lab: LabEntry = {
          id: makeId(),
          patient_id: input.patient_id,
          source_type: input.source_type,
          center_name: center,
          report_date: input.report_date,
          report_id: reportId,
          ...vals,
          anc: computedAnc,
          notes: input.notes.trim(),
          created_by: user.display_name,
          created_at: now,
        };
        await db.lab_entries.put(lab);
        await queueMutation('lab_entry', lab.id, 'upsert', lab);
      }

      await recordAudit(
        input.patient_id,
        hasPhotos ? 'report' : 'lab_entry',
        reportId || input.patient_id,
        'created',
        `${input.source_type === 'outside' ? `Outside (${center})` : 'In-house'} ${
          hasPhotos ? `report (${input.photos?.length} photo${input.photos && input.photos.length > 1 ? 's' : ''})` : 'labs'
        }`
      );
      await refreshAll();
      void triggerSync();
      notify(
        hasPhotos
          ? `Saved report with ${input.photos?.length} compressed photo(s)`
          : 'Lab results saved',
        'success'
      );
    },
    [notify, recordAudit, refreshAll, rememberCenter, triggerSync, user]
  );

  const adminCreateUser: AppContextValue['adminCreateUser'] = useCallback(
    async (input) => {
      if (user?.role !== 'admin') return { ok: false, error: 'Admin permission required.' };
      const cleanUsername = input.username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
      if (!cleanUsername || cleanUsername.length < 3) {
        return { ok: false, error: 'Username must be at least 3 characters (letters, digits, dot, _).' };
      }

      if (settings.mode === 'demo') {
        const exists = profiles.some((p) => p.username === cleanUsername);
        if (exists) return { ok: false, error: 'Username already exists.' };
        const p: Profile = {
          id: makeId(),
          username: cleanUsername,
          display_name: input.display_name.trim(),
          role: input.role,
          active: true,
          created_at: new Date().toISOString(),
        };
        await db.profiles.put(p);
        await refreshAll();
        notify(`Demo account "${cleanUsername}" created`, 'success');
        return { ok: true };
      }

      if (!supabase || !navigator.onLine) {
        return { ok: false, error: 'Internet connection required to create accounts.' };
      }
      const { data, error } = await supabase.functions.invoke('admin-users', {
        body: {
          action: 'create',
          username: cleanUsername,
          display_name: input.display_name.trim(),
          password: input.password,
          role: input.role,
        },
      });
      if (error) return { ok: false, error: error.message };
      if (data?.error) return { ok: false, error: data.error };
      await triggerSync();
      notify(`Account "${cleanUsername}" created`, 'success');
      return { ok: true };
    },
    [notify, profiles, refreshAll, settings.mode, triggerSync, user]
  );

  const adminToggleUserActive: AppContextValue['adminToggleUserActive'] = useCallback(
    async (profileId) => {
      if (user?.role !== 'admin') return { ok: false, error: 'Admin permission required.' };
      if (profileId === user.id) return { ok: false, error: 'You cannot deactivate your own account.' };
      const target = profiles.find((p) => p.id === profileId);
      if (!target) return { ok: false, error: 'User not found.' };

      if (settings.mode === 'demo') {
        await db.profiles.update(profileId, { active: !target.active });
        await refreshAll();
        return { ok: true };
      }
      if (!supabase || !navigator.onLine) {
        return { ok: false, error: 'Internet connection required.' };
      }
      const { data, error } = await supabase.functions.invoke('admin-users', {
        body: { action: 'toggle_active', user_id: profileId, active: !target.active },
      });
      if (error) return { ok: false, error: error.message };
      if (data?.error) return { ok: false, error: data.error };
      await triggerSync();
      return { ok: true };
    },
    [profiles, refreshAll, settings.mode, user]
  );

  const resetDemoData = useCallback(async () => {
    await clearClinicalData();
    await db.profiles.clear();
    await seedDemoDataIfEmpty();
    await refreshAll();
    notify('Demo cases reset to defaults', 'info');
  }, [notify, refreshAll]);

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      user,
      profiles,
      settings,
      online,
      syncing,
      pendingSync,
      failedSync,
      lastSyncError,
      patients,
      protocols,
      handovers,
      tasks,
      labs,
      reports,
      photos,
      transfers,
      auditLogs,
      toasts,
      canEdit: Boolean(user && (user.role === 'admin' || user.role === 'resident')),
      isAdmin: user?.role === 'admin',
      cloudConfigured: isCloudConfigured,
      notify,
      dismissToast,
      refreshAll,
      updateSettings,
      loginCloud,
      enterDemoMode,
      switchDemoUser,
      logout,
      forceLogout,
      triggerSync,
      createPatient,
      updatePatient,
      transferPatient,
      toggleDischarge,
      saveProtocol,
      createHandover,
      updateHandover,
      deleteHandover,
      resolveConflict,
      addTask,
      toggleTask,
      deleteTask,
      addLabAndOrReport,
      adminCreateUser,
      adminToggleUserActive,
      resetDemoData,
    }),
    [
      addLabAndOrReport,
      addTask,
      adminCreateUser,
      adminToggleUserActive,
      auditLogs,
      createHandover,
      createPatient,
      deleteHandover,
      deleteTask,
      dismissToast,
      enterDemoMode,
      failedSync,
      forceLogout,
      handovers,
      labs,
      lastSyncError,
      loginCloud,
      logout,
      notify,
      online,
      patients,
      pendingSync,
      photos,
      profiles,
      protocols,
      ready,
      refreshAll,
      reports,
      resetDemoData,
      resolveConflict,
      saveProtocol,
      settings,
      switchDemoUser,
      syncing,
      tasks,
      toasts,
      toggleDischarge,
      toggleTask,
      transferPatient,
      transfers,
      triggerSync,
      updatePatient,
      updateSettings,
      user,
    ]
  );

  return (
    <AppContext.Provider value={value}>
      <I18nProvider lang={settings.lang === 'ar' ? 'ar' : 'en'}>{children}</I18nProvider>
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
