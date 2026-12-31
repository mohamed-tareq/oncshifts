import {
  AlertTriangle,
  Archive,
  Copy,
  Plus,
  RotateCcw,
  Search,
  Square,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useI18n } from '../i18n/I18nContext';
import {
  LAB_FIELDS,
  SEVERITY_META,
  SUB_UNIT_MAP,
  SUB_UNITS,
  URGENT_FLAG_MAP,
} from '../lib/constants';
import { calcCycleDay, formatShortDate, getInitials, todayISO } from '../lib/dates';
import { copyTextToClipboard, formatUnitWhatsApp } from '../lib/whatsapp';
import type { Handover, LabEntry, Patient, Severity, SubUnit } from '../types/clinical';
import { En } from './En';

interface BoardViewProps {
  onOpenPatient: (patientId: string) => void;
  onOpenNewPatient: () => void;
}

const FLAG_PRIORITY: Record<string, number> = {
  febrile_neutropenia: 0,
  tls_risk: 1,
  bleeding_risk: 2,
  isolation: 3,
  transfusion_dependent: 4,
  active_chemo: 5,
  central_line: 6,
};

export function BoardView({ onOpenPatient, onOpenNewPatient }: BoardViewProps) {
  const {
    patients,
    protocols,
    handovers,
    tasks,
    labs,
    settings,
    user,
    canEdit,
    toggleDischarge,
    notify,
  } = useApp();
  const { t, lang } = useI18n();

  const [unitFilter, setUnitFilter] = useState<'all' | SubUnit>('all');
  const [onlyMine, setOnlyMine] = useState(false);
  const [onlyFn, setOnlyFn] = useState(false);
  const [onlyOpenTasks, setOnlyOpenTasks] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [viewMode, setViewMode] = useState<'compact' | 'detailed'>('compact');
  const [search, setSearch] = useState('');

  const activePatients = useMemo(
    () => patients.filter((p) => p.status === 'active'),
    [patients]
  );

  const archivedPatients = useMemo(
    () => patients.filter((p) => p.status === 'discharged'),
    [patients]
  );

  const archivedMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q && !showArchived) return [];
    return archivedPatients
      .filter((p) => {
        if (!q) return true;
        const hay = `${p.short_name} ${p.mrn} ${p.phone || ''} ${p.address || ''} ${p.diagnosis}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }, [archivedPatients, search, showArchived]);

  const unitCounts = useMemo(() => {
    const map: Record<string, number> = { all: activePatients.length };
    for (const u of SUB_UNITS) {
      map[u.id] = activePatients.filter((p) => p.sub_unit === u.id).length;
    }
    return map;
  }, [activePatients]);

  const enriched = useMemo(() => {
    return activePatients.map((patient) => {
      const protocol = protocols.find((cp) => cp.patient_id === patient.id && cp.active);
      const patientHandovers = handovers
        .filter((h) => h.patient_id === patient.id && !h.conflict_of_id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      const latestHandover = patientHandovers[0];
      const previousHandover = patientHandovers[1];
      const hasConflict = handovers.some(
        (h) => h.patient_id === patient.id && h.conflict_of_id && !h.conflict_resolved
      );
      const openTasks = tasks.filter((tk) => tk.patient_id === patient.id && !tk.is_done);
      const latestLab = labs
        .filter((l) => l.patient_id === patient.id)
        .sort(
          (a, b) =>
            b.report_date.localeCompare(a.report_date) || b.created_at.localeCompare(a.created_at)
        )[0];

      return { patient, protocol, latestHandover, previousHandover, hasConflict, openTasks, latestLab };
    });
  }, [activePatients, handovers, labs, protocols, tasks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched
      .filter(({ patient, latestHandover, openTasks }) => {
        if (unitFilter !== 'all' && patient.sub_unit !== unitFilter) return false;
        if (onlyFn && !patient.flags.includes('febrile_neutropenia')) return false;
        if (onlyOpenTasks && openTasks.length === 0) return false;
        if (onlyMine && user) {
          const isMyPatient =
            patient.updated_by === user.id || latestHandover?.author_id === user.id;
          if (!isMyPatient) return false;
        }
        if (q) {
          const hay =
            `${patient.short_name} ${patient.mrn} ${patient.phone || ''} ${patient.address || ''} ${patient.diagnosis}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.patient.short_name.localeCompare(b.patient.short_name));
  }, [enriched, onlyFn, onlyMine, onlyOpenTasks, search, unitFilter, user]);

  const grouped = useMemo(() => {
    const order: Severity[] = ['unstable', 'watcher', 'stable'];
    return order
      .map((sev) => ({
        severity: sev,
        items: filtered.filter((it) => it.patient.severity === sev),
      }))
      .filter((g) => g.items.length > 0);
  }, [filtered]);

  const handleCopyUnitWhatsApp = async () => {
    const label = unitFilter === 'all' ? 'All Units' : SUB_UNIT_MAP[unitFilter].label;
    const text = formatUnitWhatsApp({
      unitLabel: label,
      items: filtered.map((e) => ({
        patient: e.patient,
        protocol: e.protocol,
        handover: e.latestHandover,
        previousHandover: e.previousHandover,
        latestLab: e.latestLab,
        openTasks: e.openTasks,
      })),
      initialsOnly: settings.whatsapp_initials_only,
      shiftDate: todayISO(),
    });
    const ok = await copyTextToClipboard(text);
    notify(
      ok
        ? `Copied ${label} handover (${filtered.length} patients) for WhatsApp`
        : 'Could not copy automatically — please allow clipboard access.',
      ok ? 'success' : 'warning'
    );
  };

  return (
    <div className="space-y-3 pb-24">
      {/* Sub-unit pills */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto py-0.5">
        <button
          onClick={() => setUnitFilter('all')}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
            unitFilter === 'all'
              ? 'bg-slate-900 text-white dark:bg-teal-600'
              : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
          }`}
        >
          {t('unit.all')} ({unitCounts.all})
        </button>
        {SUB_UNITS.map((u) => (
          <button
            key={u.id}
            onClick={() => setUnitFilter(u.id)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              unitFilter === u.id
                ? u.color
                : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            {lang === 'ar'
              ? t(
                  u.id === 'ward'
                    ? 'unit.ward'
                    : u.id === 'icu'
                      ? 'unit.icuShort'
                      : u.id === 'daycare'
                        ? 'unit.daycareShort'
                        : 'unit.erShort'
                )
              : u.short}{' '}
            ({unitCounts[u.id] || 0})
          </button>
        ))}
        {archivedPatients.length > 0 && (
          <button
            onClick={() => setShowArchived((v) => !v)}
            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              showArchived
                ? 'bg-slate-700 text-white dark:bg-slate-200 dark:text-slate-900'
                : 'border border-dashed border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
            }`}
          >
            <Archive className="h-3.5 w-3.5" />
            {t('common.archived')} ({archivedPatients.length})
          </button>
        )}
      </div>

      {/* Search + WhatsApp Copy */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('board.searchPlaceholder')}
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pe-8 ps-9 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <button
          onClick={() => void handleCopyUnitWhatsApp()}
          className="flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
          title="Copy formatted handover for WhatsApp shift group"
        >
          <Copy className="h-4 w-4" />
          <span className="hidden sm:inline">{t('board.whatsapp')}</span>
          <span className="sm:hidden">WA</span>
        </button>
      </div>

      {/* Quick Filters + Compact/Detailed Switch */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
          <button
            onClick={() => setOnlyMine((v) => !v)}
            className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
              onlyMine
                ? 'border-teal-600 bg-teal-50 text-teal-900 dark:bg-teal-950/60 dark:text-teal-200'
                : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            My patients
          </button>
          <button
            onClick={() => setOnlyFn((v) => !v)}
            className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
              onlyFn
                ? 'border-red-500 bg-red-50 text-red-800 dark:bg-red-950/60 dark:text-red-200'
                : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            Febrile neutropenia
          </button>
          <button
            onClick={() => setOnlyOpenTasks((v) => !v)}
            className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
              onlyOpenTasks
                ? 'border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            Pending tasks
          </button>
        </div>

        <div className="flex shrink-0 rounded-lg bg-slate-200/80 p-0.5 text-[10px] font-bold dark:bg-slate-800">
          <button
            onClick={() => setViewMode('compact')}
            className={`rounded-md px-2 py-1 ${
              viewMode === 'compact'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-500'
            }`}
          >
            Compact
          </button>
          <button
            onClick={() => setViewMode('detailed')}
            className={`rounded-md px-2 py-1 ${
              viewMode === 'detailed'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-500'
            }`}
          >
            Detailed
          </button>
        </div>
      </div>

      {/* Grouped Patient Cards */}
      {grouped.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            {t('board.noMatches')}
          </p>
          {canEdit && (
            <button
              onClick={onOpenNewPatient}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" /> {t('board.admitNew')}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map((group) => {
            const meta = SEVERITY_META[group.severity];
            return (
              <section key={group.severity} className="space-y-2">
                <div className="flex items-center gap-2 px-1">
                  <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {meta.label} ({group.items.length})
                  </h3>
                </div>
                <div className="space-y-2">
                  {group.items.map(({ patient, protocol, latestHandover, hasConflict, openTasks, latestLab }) => (
                    <PatientCard
                      key={patient.id}
                      patient={patient}
                      protocol={protocol}
                      latestHandover={latestHandover}
                      hasConflict={hasConflict}
                      openTasksCount={openTasks.length}
                      urgentTasksCount={openTasks.filter((tk) => tk.priority === 'urgent').length}
                      latestLab={latestLab}
                      detailed={viewMode === 'detailed'}
                      onOpen={() => onOpenPatient(patient.id)}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Archived / Discharged Matches */}
      {archivedMatches.length > 0 && (
        <div className="space-y-2 pt-2">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
            <Archive className="h-3.5 w-3.5" />
            {t('board.archivedMatches')} ({archivedMatches.length})
          </div>
          {archivedMatches.map((pt) => (
            <div
              key={pt.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50/90 p-3.5 dark:border-slate-700 dark:bg-slate-900/60"
            >
              <button onClick={() => onOpenPatient(pt.id)} className="min-w-0 flex-1 text-start">
                <div className="flex flex-wrap items-center gap-1.5">
                  <En inline className="font-bold text-slate-800 dark:text-slate-100">
                    {pt.short_name}
                  </En>
                  <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                    {t('common.archived')}
                  </span>
                </div>
                <En className="mt-0.5 truncate text-xs text-slate-500">
                  {pt.diagnosis} · MRN {pt.mrn}
                  {pt.address ? ` · ${pt.address}` : ''}
                </En>
              </button>
              {canEdit && (
                <button
                  onClick={() => void toggleDischarge(pt.id)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-900 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {t('common.readmit')}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Floating Add Patient button */}
      {canEdit && (
        <button
          onClick={onOpenNewPatient}
          className="fixed bottom-20 end-4 z-30 flex items-center gap-2 rounded-full bg-teal-700 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-teal-900/30 transition hover:bg-teal-800 active:scale-95"
        >
          <Plus className="h-5 w-5" />
          {t('board.newPatient')}
        </button>
      )}
    </div>
  );
}

function PatientCard({
  patient,
  protocol,
  latestHandover,
  hasConflict,
  openTasksCount,
  urgentTasksCount,
  latestLab,
  detailed,
  onOpen,
}: {
  patient: Patient;
  protocol?: ReturnType<typeof useApp>['protocols'][number];
  latestHandover?: Handover;
  hasConflict: boolean;
  openTasksCount: number;
  urgentTasksCount: number;
  latestLab?: LabEntry;
  detailed: boolean;
  onOpen: () => void;
}) {
  const sev = SEVERITY_META[patient.severity];
  const unit = SUB_UNIT_MAP[patient.sub_unit];
  const today = todayISO();

  // Only ABNORMAL labs on the compact Board card (dated if older than today)
  const abnormalLabs = (['anc', 'hb', 'plt', 'crp', 'k', 'creat', 'uric'] as const)
    .map((key) => {
      const val = latestLab?.[key];
      if (val == null) return null;
      const def = LAB_FIELDS.find((f) => f.key === key)!;
      const tone = def.criticalCheck?.(val);
      if (!tone) return null;
      return { key, short: def.short, val, tone };
    })
    .filter(Boolean) as Array<{ key: string; short: string; val: number; tone: 'critical' | 'warn' }>;

  const labDateOld = latestLab?.report_date && latestLab.report_date !== today;

  // Priority flags: show top 2 + overflow count
  const sortedFlags = [...patient.flags].sort(
    (a, b) => (FLAG_PRIORITY[a] ?? 9) - (FLAG_PRIORITY[b] ?? 9)
  );
  const visibleFlags = sortedFlags.slice(0, 2);
  const extraFlagCount = Math.max(0, sortedFlags.length - visibleFlags.length);

  return (
    <button
      onClick={onOpen}
      className="flex w-full overflow-hidden rounded-2xl border border-slate-200 bg-white text-start shadow-sm transition hover:border-teal-400 active:scale-[0.99] dark:border-slate-800 dark:bg-slate-900"
    >
      <div className={`w-1.5 shrink-0 ${sev.bar}`} />

      <div className="min-w-0 flex-1 space-y-1.5 p-3">
        {/* Line 1: Initials/Name · Age         SEVERITY */}
        <div className="flex items-center justify-between gap-2">
          <En className="truncate text-[15px] font-bold text-slate-900 dark:text-white">
            {getInitials(patient.short_name)}{' '}
            <span className="text-xs font-normal text-slate-500">· {patient.age_label}</span>
          </En>
          <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${sev.pill}`}>
            {sev.label}
          </span>
        </div>

        {/* Line 2: Diagnosis · Unit (+ chemo day in Detailed mode only) */}
        <En className="truncate text-xs text-slate-600 dark:text-slate-400">
          {patient.diagnosis} · {unit.short}
          {detailed && protocol
            ? ` · ${protocol.protocol_name.split(' ')[0]} C${protocol.cycle_number}D${calcCycleDay(protocol.cycle_start_date)}`
            : ''}
        </En>

        {/* Conflict alert (always kept visible) */}
        {hasConflict && (
          <div className="flex items-center gap-1.5 rounded-lg bg-amber-100 px-2 py-1 text-[11px] font-semibold text-amber-900">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            Offline edit conflict — tap to compare
          </div>
        )}

        {/* Line 3: Flags (+N)    Abnormal labs (dated if old) */}
        {(visibleFlags.length > 0 || abnormalLabs.length > 0) && (
          <En className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <div className="flex items-center gap-1">
              {visibleFlags.map((f) => (
                <span
                  key={f}
                  className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${URGENT_FLAG_MAP[f].chip}`}
                >
                  {URGENT_FLAG_MAP[f].short}
                </span>
              ))}
              {extraFlagCount > 0 && (
                <span className="text-[10px] font-semibold text-slate-400">+{extraFlagCount}</span>
              )}
            </div>
            {abnormalLabs.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                {abnormalLabs.slice(0, 3).map((lab) => (
                  <span
                    key={lab.key}
                    className={
                      lab.tone === 'critical'
                        ? 'font-bold text-red-700 dark:text-red-400'
                        : 'font-semibold text-amber-700 dark:text-amber-300'
                    }
                  >
                    {lab.short} {lab.val}
                  </span>
                ))}
                {labDateOld && latestLab && (
                  <span className="font-sans text-[10px] text-slate-400">
                    ({formatShortDate(latestLab.report_date)})
                  </span>
                )}
              </div>
            )}
          </En>
        )}

        {/* Line 4: One-line Watch-out */}
        {latestHandover?.watch_outs?.trim() && (
          <p
            dir="auto"
            className="truncate text-[11px] font-medium text-amber-800 dark:text-amber-300"
          >
            ⚠ Watch: {latestHandover.watch_outs.trim()}
          </p>
        )}

        {/* Detailed mode extra: handover summary preview */}
        {detailed && latestHandover?.summary?.trim() && (
          <p dir="auto" className="line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
            {latestHandover.summary.trim()}
          </p>
        )}

        {/* Line 5: Open tasks count */}
        {openTasksCount > 0 && (
          <div className="flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
            <Square className="h-3 w-3 shrink-0 text-slate-400" />
            <span>
              {openTasksCount} task{openTasksCount === 1 ? '' : 's'}
              {urgentTasksCount > 0 && (
                <span className="font-semibold text-rose-700 dark:text-rose-400">
                  {' '}({urgentTasksCount} urgent)
                </span>
              )}
            </span>
          </div>
        )}
      </div>
    </button>
  );
}
