import {
  AlertTriangle,
  Archive,
  CheckSquare,
  Copy,
  FileImage,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Syringe,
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
import { calcCycleDay, formatTimeAgo, todayISO } from '../lib/dates';
import { copyTextToClipboard, formatUnitWhatsApp } from '../lib/whatsapp';
import type { Patient, Severity, SubUnit } from '../types/clinical';
import { En } from './En';

interface BoardViewProps {
  onOpenPatient: (patientId: string) => void;
  onOpenNewPatient: () => void;
}

export function BoardView({ onOpenPatient, onOpenNewPatient }: BoardViewProps) {
  const {
    patients,
    protocols,
    handovers,
    tasks,
    labs,
    photos,
    settings,
    canEdit,
    toggleDischarge,
    notify,
  } = useApp();
  const { t, lang } = useI18n();

  const [unitFilter, setUnitFilter] = useState<'all' | SubUnit>('all');
  const [sevFilter, setSevFilter] = useState<'all' | Severity>('all');
  const [onlyFn, setOnlyFn] = useState(false);
  const [onlyOpenTasks, setOnlyOpenTasks] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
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
      const hasConflict = handovers.some(
        (h) => h.patient_id === patient.id && h.conflict_of_id && !h.conflict_resolved
      );
      const openTasks = tasks.filter((t) => t.patient_id === patient.id && !t.is_done);
      const latestLab = labs
        .filter((l) => l.patient_id === patient.id)
        .sort((a, b) => b.report_date.localeCompare(a.report_date) || b.created_at.localeCompare(a.created_at))[0];
      const photoCount = photos.filter((ph) => ph.patient_id === patient.id).length;

      return { patient, protocol, latestHandover, hasConflict, openTasks, latestLab, photoCount };
    });
  }, [activePatients, handovers, labs, photos, protocols, tasks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched
      .filter(({ patient, openTasks }) => {
        if (unitFilter !== 'all' && patient.sub_unit !== unitFilter) return false;
        if (sevFilter !== 'all' && patient.severity !== sevFilter) return false;
        if (onlyFn && !patient.flags.includes('febrile_neutropenia')) return false;
        if (onlyOpenTasks && openTasks.length === 0) return false;
        if (q) {
          const hay =
            `${patient.short_name} ${patient.mrn} ${patient.phone || ''} ${patient.address || ''} ${patient.diagnosis}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const sevDiff =
          SEVERITY_META[a.patient.severity].rank - SEVERITY_META[b.patient.severity].rank;
        if (sevDiff !== 0) return sevDiff;
        return a.patient.short_name.localeCompare(b.patient.short_name);
      });
  }, [enriched, onlyFn, onlyOpenTasks, search, sevFilter, unitFilter]);

  const unstableCount = activePatients.filter((p) => p.severity === 'unstable').length;
  const fnCount = activePatients.filter((p) => p.flags.includes('febrile_neutropenia')).length;
  const openTasksTotal = tasks.filter(
    (t) => !t.is_done && activePatients.some((p) => p.id === t.patient_id)
  ).length;

  const handleCopyUnitWhatsApp = async () => {
    const label = unitFilter === 'all' ? 'All Units' : SUB_UNIT_MAP[unitFilter].label;
    const text = formatUnitWhatsApp({
      unitLabel: label,
      items: filtered.map((e) => ({
        patient: e.patient,
        protocol: e.protocol,
        handover: e.latestHandover,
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
      {/* Quick Status Strip */}
      <div className="grid grid-cols-3 gap-2">
        <button
          onClick={() => setSevFilter(sevFilter === 'unstable' ? 'all' : 'unstable')}
          className={`rounded-xl border px-3 py-2 text-left transition ${
            sevFilter === 'unstable'
              ? 'border-red-500 bg-red-50 dark:bg-red-950/50'
              : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
          }`}
        >
          <div className="text-lg font-bold text-red-600 dark:text-red-400">{unstableCount}</div>
          <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">{t('board.unstable')}</div>
        </button>
        <button
          onClick={() => setOnlyFn(!onlyFn)}
          className={`rounded-xl border px-3 py-2 text-left transition ${
            onlyFn
              ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50'
              : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
          }`}
        >
          <div className="text-lg font-bold text-rose-700 dark:text-rose-400">{fnCount}</div>
          <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">{t('board.fn')}</div>
        </button>
        <button
          onClick={() => setOnlyOpenTasks(!onlyOpenTasks)}
          className={`rounded-xl border px-3 py-2 text-left transition ${
            onlyOpenTasks
              ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50'
              : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
          }`}
        >
          <div className="text-lg font-bold text-teal-700 dark:text-teal-400">{openTasksTotal}</div>
          <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">{t('board.openTodos')}</div>
        </button>
      </div>

      {/* Sub-unit filter pills */}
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

      {/* Search + WhatsApp Copy Row */}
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

      {/* Active filter reset */}
      {(sevFilter !== 'all' || onlyFn || onlyOpenTasks) && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">Filtered:</span>
          {sevFilter !== 'all' && (
            <button
              onClick={() => setSevFilter('all')}
              className="flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 font-medium dark:bg-slate-800"
            >
              {SEVERITY_META[sevFilter].label} <X className="h-3 w-3" />
            </button>
          )}
          {onlyFn && (
            <button
              onClick={() => setOnlyFn(false)}
              className="flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 font-medium text-rose-800 dark:bg-rose-950 dark:text-rose-200"
            >
              FN <X className="h-3 w-3" />
            </button>
          )}
          {onlyOpenTasks && (
            <button
              onClick={() => setOnlyOpenTasks(false)}
              className="flex items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5 font-medium text-teal-800 dark:bg-teal-950 dark:text-teal-200"
            >
              Open tasks <X className="h-3 w-3" />
            </button>
          )}
        </div>
      )}

      {/* Patient Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No matching patients in this view.
          </p>
          {canEdit && (
            <button
              onClick={onOpenNewPatient}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" /> Admit New Patient
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map(({ patient, protocol, latestHandover, hasConflict, openTasks, latestLab, photoCount }) => {
            const sev = SEVERITY_META[patient.severity];
            const unit = SUB_UNIT_MAP[patient.sub_unit];
            return (
              <PatientCard
                key={patient.id}
                patient={patient}
                sev={sev}
                unit={unit}
                protocol={protocol}
                latestHandover={latestHandover}
                hasConflict={hasConflict}
                openTasksCount={openTasks.length}
                urgentTasksCount={openTasks.filter((t) => t.priority === 'urgent').length}
                latestLab={latestLab}
                photoCount={photoCount}
                showContact={search.trim().length > 0}
                onOpen={() => onOpenPatient(patient.id)}
              />
            );
          })}
        </div>
      )}

      {/* Archived / Discharged Matches (searchable right from Board!) */}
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

const FLAG_PRIORITY: Record<string, number> = {
  febrile_neutropenia: 0,
  tls_risk: 1,
  bleeding_risk: 2,
  isolation: 3,
  transfusion_dependent: 4,
  active_chemo: 5,
  central_line: 6,
};

function PatientCard({
  patient,
  sev,
  unit,
  protocol,
  latestHandover,
  hasConflict,
  openTasksCount,
  urgentTasksCount,
  latestLab,
  photoCount,
  showContact,
  onOpen,
}: {
  patient: Patient;
  sev: (typeof SEVERITY_META)[Severity];
  unit: (typeof SUB_UNIT_MAP)[SubUnit];
  protocol?: ReturnType<typeof useApp>['protocols'][number];
  latestHandover?: ReturnType<typeof useApp>['handovers'][number];
  hasConflict: boolean;
  openTasksCount: number;
  urgentTasksCount: number;
  latestLab?: ReturnType<typeof useApp>['labs'][number];
  photoCount: number;
  showContact: boolean;
  onOpen: () => void;
}) {
  const keyLabChips = (['anc', 'hb', 'plt', 'crp'] as const)
    .map((key) => {
      const val = latestLab?.[key];
      if (val == null) return null;
      const def = LAB_FIELDS.find((f) => f.key === key)!;
      const tone = def.criticalCheck?.(val);
      return { key, short: def.short, val, tone };
    })
    .filter(Boolean) as Array<{ key: string; short: string; val: number; tone?: 'critical' | 'warn' | null }>;

  // Show only top 2 priority flags on the board card to eliminate clutter; rest collapse into +N
  const sortedFlags = [...patient.flags].sort(
    (a, b) => (FLAG_PRIORITY[a] ?? 9) - (FLAG_PRIORITY[b] ?? 9)
  );
  const visibleFlags = sortedFlags.slice(0, 2);
  const extraFlagCount = Math.max(0, sortedFlags.length - visibleFlags.length);

  return (
    <button
      onClick={onOpen}
      className="group relative flex w-full overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm transition hover:border-teal-400 active:scale-[0.99] dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Left severity bar */}
      <div className={`w-1.5 shrink-0 ${sev.bar}`} />

      <div className="min-w-0 flex-1 space-y-1.5 p-3.5">
        {/* Top Row: Name, Diagnosis/Chemo, Severity + quiet Unit */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0">
              <span className="truncate text-base font-bold text-slate-900 dark:text-white">
                {patient.short_name}
              </span>
              <span className="text-xs font-medium text-slate-500">
                {patient.age_label} · {patient.sex}
              </span>
              <span className="font-mono text-[11px] text-slate-400">{patient.mrn}</span>
            </div>
            <div className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-400">
              {patient.diagnosis}
              {protocol && (
                <span className="text-slate-400 dark:text-slate-500">
                  {' '}· {protocol.protocol_name.split(' ')[0]} C{protocol.cycle_number}D
                  {calcCycleDay(protocol.cycle_start_date)}
                </span>
              )}
            </div>
            {showContact && (patient.address || patient.phone) && (
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {patient.address && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                    {patient.address}
                  </span>
                )}
                {patient.phone && (
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Phone className="h-3 w-3 shrink-0 text-teal-600 dark:text-teal-400" />
                    {patient.phone}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-col items-end gap-0.5">
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${sev.pill}`}>
              {sev.label}
            </span>
            <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              {unit.short}
            </span>
          </div>
        </div>

        {/* Conflict alert */}
        {hasConflict && (
          <div className="flex items-center gap-1.5 rounded-lg bg-amber-100 px-2 py-1 text-[11px] font-semibold text-amber-900">
            <AlertTriangle className="h-3.5 w-3.5" />
            Offline edit conflict — tap to compare & keep
          </div>
        )}

        {/* Single calm status line: top 2 flags (+N) + key labs */}
        {(visibleFlags.length > 0 || keyLabChips.length > 0) && (
          <En className="flex flex-wrap items-center gap-x-2 gap-y-1">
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
            {visibleFlags.length > 0 && keyLabChips.length > 0 && (
              <span className="text-slate-300 dark:text-slate-700">|</span>
            )}
            {keyLabChips.map((chip) => (
              <span
                key={chip.key}
                className={`font-mono text-[11px] ${
                  chip.tone === 'critical'
                    ? 'rounded bg-red-100 px-1 font-bold text-red-800 dark:bg-red-950 dark:text-red-200'
                    : chip.tone === 'warn'
                      ? 'font-bold text-amber-700 dark:text-amber-300'
                      : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {chip.short} {chip.val}
              </span>
            ))}
            {latestLab?.source_type === 'outside' && (
              <span className="text-[10px] text-sky-700 dark:text-sky-400">
                ({latestLab.center_name})
              </span>
            )}
          </En>
        )}

        {/* Handover Preview */}
        {latestHandover?.summary && (
          <p
            dir="auto"
            className="line-clamp-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300"
          >
            {latestHandover.summary}
          </p>
        )}

        {/* Footer Meta */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-1.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span className="truncate">
            {latestHandover
              ? `${latestHandover.author_name} · ${formatTimeAgo(latestHandover.created_at)}`
              : `Added by ${patient.updated_by_name} · ${formatTimeAgo(patient.updated_at)}`}
          </span>
          <div className="flex shrink-0 items-center gap-2.5">
            {photoCount > 0 && (
              <span className="inline-flex items-center gap-0.5 font-medium text-sky-700 dark:text-sky-300">
                <FileImage className="h-3.5 w-3.5" />
                {photoCount}
              </span>
            )}
            {openTasksCount > 0 && (
              <span
                className={`inline-flex items-center gap-0.5 font-semibold ${
                  urgentTasksCount > 0
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-teal-700 dark:text-teal-400'
                }`}
              >
                <CheckSquare className="h-3.5 w-3.5" />
                {openTasksCount}
              </span>
            )}
          </div>
        </div>
      </div>
    </button>
  );
}
