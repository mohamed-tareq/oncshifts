import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  BookmarkPlus,
  Calculator,
  Camera,
  CheckCircle2,
  ChevronDown,
  Circle,
  Clock,
  Copy,
  FileImage,
  ListChecks,
  MapPin,
  MoreHorizontal,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Syringe,
  Trash2,
  UserMinus,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useI18n } from '../i18n/I18nContext';
import {
  BLOOD_GROUPS,
  LAB_FIELDS,
  REPORT_TYPE_MAP,
  SEVERITY_META,
  SUB_UNIT_MAP,
  SUB_UNITS,
  URGENT_FLAG_MAP,
  URGENT_FLAGS,
} from '../lib/constants';
import {
  calcCycleDay,
  formatDateTime,
  formatShortDate,
  formatTimeAgo,
  todayISO,
} from '../lib/dates';
import { getSignedPhotoUrl } from '../lib/sync';
import { parseClinicalNumber, validateClinicalValue } from '../lib/numeric';
import { findDuplicateMrn } from '../lib/patients';
import { copyTextToClipboard, formatPatientWhatsApp } from '../lib/whatsapp';
import type {
  ClinicalReport,
  LabEntry,
  ReportPhoto,
  Severity,
  SubUnit,
  TaskPriority,
  UrgentFlag,
} from '../types/clinical';
import { CalculatorsModal } from './CalculatorsModal';
import { ChecklistsModal } from './ChecklistsModal';
import { En } from './En';
import { PhotoReportModal } from './PhotoReportModal';
import { PhotoViewerModal } from './PhotoViewerModal';
import { VoiceTextarea } from './VoiceTextarea';

interface PatientDetailViewProps {
  patientId: string;
  onBack: () => void;
}

export function PatientDetailView({ patientId, onBack }: PatientDetailViewProps) {
  const {
    patients,
    protocols,
    handovers,
    tasks,
    labs,
    reports,
    photos,
    transfers,
    auditLogs,
    settings,
    user,
    canEdit,
    notify,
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
  } = useApp();
  const { t } = useI18n();

  const patient = patients.find((p) => p.id === patientId);
  const [tab, setTab] = useState<'handover' | 'labs' | 'tasks' | 'protocol'>('handover');
  const [showTransfer, setShowTransfer] = useState(false);
  const [showAddReport, setShowAddReport] = useState(false);
  const [showCalcs, setShowCalcs] = useState(false);
  const [showChecklists, setShowChecklists] = useState(false);
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [viewer, setViewer] = useState<{ photos: ReportPhoto[]; index: number; title: string } | null>(
    null
  );

  // Handover composer (supports new, copy-forward, AND editing any handover)
  const [showComposer, setShowComposer] = useState(false);
  const [editingHandoverId, setEditingHandoverId] = useState<string | null>(null);
  const [expandedPrevIds, setExpandedPrevIds] = useState<Record<string, boolean>>({});
  const [hoDate, setHoDate] = useState(todayISO());
  const [hoSev, setHoSev] = useState<Severity>('watcher');
  const [hoSummary, setHoSummary] = useState('');
  const [hoWatchOuts, setHoWatchOuts] = useState('');
  const [hoCopiedFrom, setHoCopiedFrom] = useState<string | null>(null);
  const [hoCarryTasks, setHoCarryTasks] = useState(true);

  // Transfer form
  const [trUnit, setTrUnit] = useState<SubUnit>('ward');
  const [trReason, setTrReason] = useState('');

  // Quick task form
  const [tkTitle, setTkTitle] = useState('');
  const [tkPriority, setTkPriority] = useState<TaskPriority>('normal');
  const [tkOwner, setTkOwner] = useState(user?.display_name || '');

  // Protocol edit form
  const activeProtocol = protocols.find((cp) => cp.patient_id === patientId && cp.active);
  const [prName, setPrName] = useState(activeProtocol?.protocol_name || '');
  const [prCycle, setPrCycle] = useState(String(activeProtocol?.cycle_number || 1));
  const [prStart, setPrStart] = useState(activeProtocol?.cycle_start_date || todayISO());
  const [prNext, setPrNext] = useState(activeProtocol?.next_due_date || '');
  const [prNotes, setPrNotes] = useState(activeProtocol?.notes || '');

  // Compact editable Basic History card
  const [editingBasicHist, setEditingBasicHist] = useState(false);
  const [basicHistDraft, setBasicHistDraft] = useState('');

  // Patient FULL personal + clinical meta edit
  const [editMeta, setEditMeta] = useState(false);
  const [mName, setMName] = useState('');
  const [mMrn, setMMrn] = useState('');
  const [mAge, setMAge] = useState('');
  const [mSex, setMSex] = useState<'M' | 'F'>('M');
  const [mDx, setMDx] = useState('');
  const [mPhone, setMPhone] = useState('');
  const [mAddress, setMAddress] = useState('');
  const [mBg, setMBg] = useState('Pending');
  const [mAllergies, setMAllergies] = useState('');
  const [mThresh, setMThresh] = useState('');
  const [mWt, setMWt] = useState('');
  const [mBsa, setMBsa] = useState('');
  const [mFlags, setMFlags] = useState<UrgentFlag[]>([]);

  useEffect(() => {
    if (patient) {
      setHoSev(patient.severity);
      setTrUnit(patient.sub_unit);
    }
  }, [patient]);

  useEffect(() => {
    if (activeProtocol) {
      setPrName(activeProtocol.protocol_name);
      setPrCycle(String(activeProtocol.cycle_number));
      setPrStart(activeProtocol.cycle_start_date);
      setPrNext(activeProtocol.next_due_date);
      setPrNotes(activeProtocol.notes);
    }
  }, [activeProtocol]);

  const patientHandovers = useMemo(
    () =>
      handovers
        .filter((h) => h.patient_id === patientId && !h.conflict_of_id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [handovers, patientId]
  );

  const unresolvedConflicts = useMemo(
    () =>
      handovers.filter(
        (h) => h.patient_id === patientId && h.conflict_of_id && !h.conflict_resolved
      ),
    [handovers, patientId]
  );

  const patientTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.patient_id === patientId)
        .sort((a, b) => Number(a.is_done) - Number(b.is_done) || a.due_shift_date.localeCompare(b.due_shift_date)),
    [tasks, patientId]
  );

  const patientLabs = useMemo(
    () =>
      labs
        .filter((l) => l.patient_id === patientId)
        .sort((a, b) => b.report_date.localeCompare(a.report_date) || b.created_at.localeCompare(a.created_at)),
    [labs, patientId]
  );

  const patientReports = useMemo(
    () =>
      reports
        .filter((r) => r.patient_id === patientId)
        .sort((a, b) => b.report_date.localeCompare(a.report_date) || b.created_at.localeCompare(a.created_at)),
    [reports, patientId]
  );

  const patientTransfers = useMemo(
    () => transfers.filter((t) => t.patient_id === patientId),
    [transfers, patientId]
  );

  const patientAudit = useMemo(
    () => auditLogs.filter((a) => a.patient_id === patientId).slice(0, 30),
    [auditLogs, patientId]
  );

  if (!patient) {
    return (
      <div className="p-6 text-center">
        <p className="text-sm text-slate-600">Patient not found.</p>
        <button onClick={onBack} className="mt-3 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white">
          Back to Board
        </button>
      </div>
    );
  }

  const sev = SEVERITY_META[patient.severity];
  const unit = SUB_UNIT_MAP[patient.sub_unit];
  const latestHandover = patientHandovers[0];
  const openTasks = patientTasks.filter((t) => !t.is_done);

  const openCopyForward = () => {
    setEditingHandoverId(null);
    setHoDate(todayISO());
    setHoSev(latestHandover?.severity || patient.severity);
    setHoSummary(latestHandover?.summary || '');
    setHoWatchOuts(latestHandover?.watch_outs || '');
    setHoCopiedFrom(latestHandover?.id || null);
    setHoCarryTasks(true);
    setShowComposer(true);
  };

  const openFreshHandover = () => {
    setEditingHandoverId(null);
    setHoDate(todayISO());
    setHoSev(patient.severity);
    setHoSummary('');
    setHoWatchOuts('');
    setHoCopiedFrom(null);
    setHoCarryTasks(false);
    setShowComposer(true);
  };

  const openEditHandover = (h: (typeof patientHandovers)[number]) => {
    setEditingHandoverId(h.id);
    setHoDate(h.shift_date);
    setHoSev(h.severity);
    setHoSummary(h.summary);
    setHoWatchOuts(h.watch_outs);
    setHoCopiedFrom(null);
    setHoCarryTasks(false);
    setShowComposer(true);
  };

  const handleDeleteHandover = async (h: (typeof patientHandovers)[number]) => {
    if (!window.confirm(`Delete "${h.shift_label}" handover?`)) return;
    await deleteHandover(h.id);
    if (editingHandoverId === h.id) {
      setShowComposer(false);
      setEditingHandoverId(null);
    }
  };

  const handleAddSummaryToHistory = async (h: (typeof patientHandovers)[number]) => {
    const clean = h.summary.trim();
    if (!clean) return;
    const line = `[${formatShortDate(h.shift_date)}] ${clean}`;
    const current = (patient.basic_history || '').trim();
    if (current.split('\n').some((existing) => existing.trim() === line)) {
      notify('Already in Basic History', 'info');
      return;
    }
    const nextHistory = current ? `${current}\n${line}` : line;
    await updatePatient(
      patient.id,
      { basic_history: nextHistory },
      `Added ${formatShortDate(h.shift_date)} handover summary to Basic History`
    );
    notify('Added summary to Basic History', 'success');
  };

  const handleSaveHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hoSummary.trim()) return;
    if (editingHandoverId) {
      await updateHandover(editingHandoverId, {
        shift_date: hoDate,
        severity: hoSev,
        summary: hoSummary,
        watch_outs: hoWatchOuts,
      });
    } else {
      await createHandover({
        patient_id: patient.id,
        shift_date: hoDate,
        severity: hoSev,
        summary: hoSummary,
        watch_outs: hoWatchOuts,
        copied_from_id: hoCopiedFrom,
        carryForwardTasks: hoCarryTasks,
      });
    }
    setEditingHandoverId(null);
    setShowComposer(false);
  };

  const handleCopyWhatsApp = async () => {
    const text = formatPatientWhatsApp({
      patient,
      protocol: activeProtocol,
      handover: latestHandover,
      previousHandover: patientHandovers[1],
      latestLab: patientLabs[0],
      openTasks,
      initialsOnly: settings.whatsapp_initials_only,
    });
    const ok = await copyTextToClipboard(text);
    notify(
      ok ? 'Copied patient handover for WhatsApp' : 'Clipboard copy failed',
      ok ? 'success' : 'warning'
    );
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await transferPatient(patient.id, trUnit, trReason);
    setTrReason('');
    setShowTransfer(false);
  };

  const startEditMeta = () => {
    setMName(patient.short_name);
    setMMrn(patient.mrn);
    setMAge(patient.age_label);
    setMSex(patient.sex);
    setMDx(patient.diagnosis);
    setMPhone(patient.phone || '');
    setMAddress(patient.address || '');
    setMBg(patient.blood_group);
    setMAllergies(patient.allergies);
    setMThresh(patient.transfusion_thresholds);
    setMWt(patient.weight_kg != null ? String(patient.weight_kg) : '');
    setMBsa(patient.bsa != null ? String(patient.bsa) : '');
    setMFlags(patient.flags);
    setEditMeta(true);
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mName.trim() || !mMrn.trim() || !mDx.trim()) return;

    const wtParsed = parseClinicalNumber(mWt);
    const bsaParsed = parseClinicalNumber(mBsa);
    if (!wtParsed.ok) {
      notify(wtParsed.message, 'error');
      return;
    }
    if (!bsaParsed.ok) {
      notify(bsaParsed.message, 'error');
      return;
    }
    const wtCheck = validateClinicalValue('weight_kg', wtParsed.value);
    const bsaCheck = validateClinicalValue('bsa', bsaParsed.value);
    if (wtCheck.level === 'block') {
      notify(wtCheck.message || 'Invalid weight.', 'error');
      return;
    }
    if (bsaCheck.level === 'block') {
      notify(bsaCheck.message || 'Invalid BSA.', 'error');
      return;
    }
    if (wtCheck.level === 'extreme' || bsaCheck.level === 'extreme') {
      const msg = [wtCheck.level === 'extreme' ? wtCheck.message : '', bsaCheck.level === 'extreme' ? bsaCheck.message : '']
        .filter(Boolean)
        .join('\n');
      if (!window.confirm(`${msg}\n\nSave anyway?`)) return;
    }
    const dup = findDuplicateMrn(patients, mMrn, patient.id);
    if (dup) {
      const st = dup.status === 'discharged' ? 'Archived' : 'Active';
      if (!window.confirm(`MRN ${mMrn.trim()} is already used by ${dup.short_name} (${st}). Save anyway?`)) {
        return;
      }
    }

    await updatePatient(
      patient.id,
      {
        short_name: mName.trim(),
        mrn: mMrn.trim(),
        age_label: mAge.trim() || patient.age_label,
        sex: mSex,
        diagnosis: mDx.trim(),
        phone: mPhone.trim(),
        address: mAddress.trim(),
        blood_group: mBg,
        allergies: mAllergies.trim() || 'None known',
        transfusion_thresholds: mThresh.trim() || 'Standard',
        weight_kg: wtParsed.value,
        bsa: bsaParsed.value,
        flags: mFlags,
      },
      `Updated personal/clinical profile (${mName.trim()} · MRN ${mMrn.trim()})`
    );
    setEditMeta(false);
    notify('Patient data updated', 'success');
  };

  const handleSaveProtocol = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prName.trim()) return;
    await saveProtocol({
      patient_id: patient.id,
      protocol_name: prName,
      cycle_number: Number.parseInt(prCycle, 10) || 1,
      cycle_start_date: prStart,
      next_due_date: prNext,
      notes: prNotes,
    });
  };

  return (
    <div className="space-y-3 pb-24">
      {/* Clean Phase 3 Sticky Top Header */}
      <div className="relative rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {/* Action row: ← Board     [Copy] [⋯] */}
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1 rounded-xl px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
            {t('pt.board')}
          </button>

          <div className="relative flex items-center gap-1.5">
            <button
              onClick={() => void handleCopyWhatsApp()}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy
            </button>
            <button
              onClick={() => setShowHeaderMenu((v) => !v)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              aria-label="More patient actions"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>

            {showHeaderMenu && (
              <div className="absolute end-0 top-10 z-30 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                <button
                  onClick={() => {
                    setShowHeaderMenu(false);
                    setShowCalcs(true);
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-start text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  <Calculator className="h-4 w-4 text-teal-600" />
                  {t('pt.calculators')}
                </button>
                {canEdit && (
                  <>
                    <button
                      onClick={() => {
                        setShowHeaderMenu(false);
                        setTab('protocol');
                        startEditMeta();
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-start text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-800"
                    >
                      <Pencil className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                      {t('pt.editData')}
                    </button>
                    <button
                      onClick={() => {
                        setShowHeaderMenu(false);
                        setShowTransfer(true);
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-start text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-800"
                    >
                      <ArrowRightLeft className="h-4 w-4 text-indigo-600" />
                      {t('common.transfer')}
                    </button>
                    <button
                      onClick={() => {
                        setShowHeaderMenu(false);
                        if (patient.status === 'active') {
                          const note = window.prompt('Discharge note (optional):', 'Afebrile, stable for follow-up');
                          if (note !== null) {
                            void toggleDischarge(patient.id, note);
                            onBack();
                          }
                        } else {
                          void toggleDischarge(patient.id);
                        }
                      }}
                      className="flex w-full items-center gap-2.5 border-t border-slate-100 px-3.5 py-2.5 text-start text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-slate-800 dark:text-rose-400 dark:hover:bg-slate-800"
                    >
                      {patient.status === 'active' ? (
                        <>
                          <UserMinus className="h-4 w-4" />
                          {t('common.discharge')}
                        </>
                      ) : (
                        <>
                          <RotateCcw className="h-4 w-4" />
                          {t('common.readmit')}
                        </>
                      )}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Name · Age         SEVERITY */}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <h1 className="truncate text-xl font-bold text-slate-900 dark:text-white">
            {patient.short_name}{' '}
            <span className="text-sm font-normal text-slate-500">· {patient.age_label}</span>
          </h1>
          <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${sev.pill}`}>
            {sev.label}
          </span>
        </div>

        {/* Diagnosis · Unit · Weight */}
        <En className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
          {patient.diagnosis} · {unit.short}
          {patient.weight_kg != null ? ` · ${patient.weight_kg} kg` : ''}
        </En>

        {/* Allergy — ALWAYS visible when present */}
        {patient.allergies && !/^(none|none known|nka|nkda|unknown|—|-)$/i.test(patient.allergies.trim()) && (
          <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-900 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200">
            ⚠ Allergy: {patient.allergies}
          </div>
        )}

        {/* Top flags (+N) */}
        {patient.flags.length > 0 && (
          <En className="mt-2 flex flex-wrap items-center gap-1.5">
            {patient.flags.slice(0, 2).map((f) => (
              <span
                key={f}
                className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${URGENT_FLAG_MAP[f].chip}`}
              >
                {URGENT_FLAG_MAP[f].short}
              </span>
            ))}
            {patient.flags.length > 2 && (
              <span className="text-[11px] font-semibold text-slate-500">
                +{patient.flags.length - 2}
              </span>
            )}
          </En>
        )}

        {/* Collapsible Details ▾ */}
        <button
          type="button"
          onClick={() => setShowDetails((v) => !v)}
          className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
        >
          Details
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showDetails ? 'rotate-180' : ''}`} />
        </button>

        {showDetails && (
          <div className="mt-2 space-y-1.5 rounded-xl border border-slate-100 bg-slate-50/90 p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200">
            <En className="flex flex-wrap gap-x-3 gap-y-1">
              <span><strong>MRN:</strong> {patient.mrn}</span>
              <span><strong>Sex:</strong> {patient.sex}</span>
              <span><strong>BG:</strong> {patient.blood_group}</span>
              {patient.bsa != null && <span><strong>BSA:</strong> {patient.bsa} m²</span>}
            </En>
            {(patient.phone || patient.address) && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {patient.phone && (
                  <a
                    href={`tel:${patient.phone.replace(/\s+/g, '')}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-teal-900 dark:border-teal-800 dark:bg-slate-900 dark:text-teal-200"
                  >
                    <Phone className="h-3 w-3" />
                    {patient.phone}
                  </a>
                )}
                {patient.address && (
                  <span dir="auto" className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                    <MapPin className="h-3 w-3 text-slate-400" />
                    {patient.address}
                  </span>
                )}
              </div>
            )}
            {activeProtocol && (
              <En className="flex items-center gap-1 text-[11px] font-semibold text-purple-800 dark:text-purple-300">
                <Syringe className="h-3 w-3" />
                {activeProtocol.protocol_name} · C{activeProtocol.cycle_number}D
                {calcCycleDay(activeProtocol.cycle_start_date)}
              </En>
            )}
            <div className="text-[11px] text-slate-600 dark:text-slate-300">
              <strong>Transfusion targets:</strong> {patient.transfusion_thresholds}
            </div>
            {patient.flags.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {patient.flags.map((f) => (
                  <span
                    key={f}
                    className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-900 dark:text-slate-300"
                  >
                    {URGENT_FLAG_MAP[f].label}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Transfer Drawer */}
        {showTransfer && canEdit && (
          <form
            onSubmit={handleTransferSubmit}
            className="mt-3 space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 dark:border-indigo-800 dark:bg-indigo-950/40"
          >
            <div className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
              Transfer Patient Sub-Unit
            </div>
            <div className="grid grid-cols-4 gap-1">
              {SUB_UNITS.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setTrUnit(u.id)}
                  className={`rounded-lg py-1.5 text-[11px] font-bold ${
                    trUnit === u.id ? u.color : 'bg-white text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {u.short}
                </button>
              ))}
            </div>
            <input
              dir="auto"
              value={trReason}
              onChange={(e) => setTrReason(e.target.value)}
              placeholder="Reason (e.g. TLS monitoring, admitted from ER)"
              className="w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs dark:bg-slate-900 dark:text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowTransfer(false)}
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-bold text-white"
              >
                Confirm Transfer
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Segmented Tabs */}
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-200/75 p-1 dark:bg-slate-800">
        {(
          [
            ['handover', t('pt.tab.handover')],
            ['labs', `${t('pt.tab.labs')} (${patientLabs.length})`],
            ['tasks', `${t('pt.tab.tasks')} (${openTasks.length})`],
            ['protocol', t('pt.tab.protocol')],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`rounded-lg py-2 text-[11px] font-bold transition ${
              tab === id
                ? 'bg-white text-teal-900 shadow-sm dark:bg-slate-900 dark:text-teal-300'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* CONFLICT BANNER */}
      {unresolvedConflicts.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-amber-400 bg-amber-50 p-3.5 text-xs text-amber-950">
          <div className="flex items-center gap-1.5 font-bold">
            <AlertTriangle className="h-4 w-4 text-amber-700" />
            Offline Handover Conflict Detected
          </div>
          {unresolvedConflicts.map((c) => (
            <div key={c.id} className="space-y-1.5 rounded-xl bg-white p-2.5">
              <div className="text-[11px] text-slate-500">
                Your offline draft by <strong>{c.author_name}</strong> ({formatDateTime(c.created_at)}):
              </div>
              <p dir="auto" className="text-slate-800">
                {c.summary}
              </p>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => void resolveConflict(c.id, true)}
                  className="rounded-lg bg-amber-700 px-2.5 py-1 text-[11px] font-bold text-white"
                >
                  Use My Version
                </button>
                <button
                  onClick={() => void resolveConflict(c.id, false)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold"
                >
                  Keep Synced Version
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 1: HANDOVER */}
      {tab === 'handover' && (
        <div className="space-y-3">
          {/* Compact permanent Basic History section */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/90 p-3 dark:border-slate-800 dark:bg-slate-900/60">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t('pt.basicHistory')}
              </span>
              {canEdit && !editingBasicHist && (
                <button
                  type="button"
                  onClick={() => {
                    setBasicHistDraft(patient.basic_history || '');
                    setEditingBasicHist(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold text-teal-700 hover:bg-white dark:text-teal-400 dark:hover:bg-slate-800"
                >
                  <Pencil className="h-3 w-3" />
                  {patient.basic_history ? t('common.edit') : t('common.add')}
                </button>
              )}
            </div>

            {editingBasicHist ? (
              <div className="mt-2 space-y-2">
                <textarea
                  dir="auto"
                  rows={3}
                  value={basicHistDraft}
                  onChange={(e) => setBasicHistDraft(e.target.value)}
                  placeholder={t('pt.basicHistoryPlaceholder')}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingBasicHist(false)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await updatePatient(
                        patient.id,
                        { basic_history: basicHistDraft.trim() },
                        'Updated basic history'
                      );
                      setEditingBasicHist(false);
                      notify('Basic history saved', 'success');
                    }}
                    className="rounded-lg bg-teal-700 px-3 py-1 text-[11px] font-bold text-white"
                  >
                    {t('common.save')}
                  </button>
                </div>
              </div>
            ) : patient.basic_history ? (
              <p
                dir="auto"
                className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-300"
              >
                {patient.basic_history}
              </p>
            ) : (
              <p className="mt-1 text-[11px] italic text-slate-400">
                {t('pt.basicHistoryPlaceholder')}
              </p>
            )}
          </div>

          {canEdit && !showComposer && (
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={openCopyForward}
                className="flex flex-col items-center justify-center rounded-xl bg-teal-700 px-3 py-2 text-white shadow-sm hover:bg-teal-800"
              >
                <span className="flex items-center gap-1.5 text-xs font-bold">
                  <Copy className="h-3.5 w-3.5" />
                  {t('pt.copyPrevTitle')}
                </span>
                <span className="text-[10px] font-normal text-teal-100">{t('pt.copyPrevSub')}</span>
              </button>
              <button
                onClick={openFreshHandover}
                className="flex flex-col items-center justify-center rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <span className="flex items-center gap-1.5 text-xs font-bold">
                  <Plus className="h-3.5 w-3.5" />
                  {t('pt.startBlankTitle')}
                </span>
                <span className="text-[10px] font-normal text-slate-500">{t('pt.startBlankSub')}</span>
              </button>
            </div>
          )}

          {showComposer && (
            <form
              onSubmit={handleSaveHandover}
              className="space-y-3 rounded-2xl border border-teal-300 bg-white p-4 shadow-sm dark:border-teal-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between">
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {editingHandoverId
                    ? 'Edit Handover'
                    : hoCopiedFrom
                      ? 'Copy Previous Shift (24h On-Call)'
                      : 'New 24h On-Call Handover'}
                </div>
                <input
                  type="date"
                  value={hoDate}
                  onChange={(e) => setHoDate(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(['unstable', 'watcher', 'stable'] as Severity[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setHoSev(s)}
                    className={`rounded-xl border py-2 text-xs font-bold ${
                      hoSev === s
                        ? SEVERITY_META[s].pill + ' ring-2 ring-offset-1'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {SEVERITY_META[s].emoji} {SEVERITY_META[s].label}
                  </button>
                ))}
              </div>

              <VoiceTextarea
                required
                label="Patient Summary (I-PASS)"
                value={hoSummary}
                onChange={setHoSummary}
                rows={4}
                placeholder="Diagnosis, acute course today, current antibiotics/chemo, vitals trend…"
              />

              <VoiceTextarea
                label="Watch-outs / Contingencies"
                value={hoWatchOuts}
                onChange={setHoWatchOuts}
                rows={3}
                placeholder="If fever ≥38°C / K+ ≥6 / bleeding -> exact action plan…"
              />

              {!editingHandoverId && (
                <label className="flex items-start gap-2 rounded-xl bg-slate-50 p-2.5 text-xs text-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={hoCarryTasks}
                    onChange={(e) => setHoCarryTasks(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-teal-600"
                  />
                  <span>
                    <span className="block font-semibold">Move unfinished tasks from earlier shifts to this shift</span>
                    <span className="block text-[11px] text-slate-500">
                      Keeps pending labs, consents, or transfusions visible on today&apos;s To-Do list so nothing gets dropped.
                    </span>
                  </span>
                </label>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingHandoverId(null);
                    setShowComposer(false);
                  }}
                  className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-300"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-teal-700 py-2.5 text-xs font-bold text-white"
                >
                  {editingHandoverId ? t('common.save') : t('pt.saveHandover')}
                </button>
              </div>
            </form>
          )}

          {/* Prominent Latest Handover + Quiet Collapsible Previous Handovers */}
          {patientHandovers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
              {t('pt.noHandovers')}
            </div>
          ) : (
            <>
              {/* CURRENT / LATEST HANDOVER (prominent card) */}
              {(() => {
                const h = patientHandovers[0];
                return (
                  <div className="overflow-hidden rounded-2xl border-2 border-teal-500/70 bg-white shadow-md shadow-teal-900/5 dark:border-teal-600/70 dark:bg-slate-900">
                    <div className="flex items-center justify-between gap-2 border-b border-teal-100 bg-teal-50/70 px-4 py-2.5 dark:border-teal-900/60 dark:bg-teal-950/40">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-teal-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                          {t('pt.latest')}
                        </span>
                        <span className="text-xs font-bold text-slate-900 dark:text-white" dir="ltr">
                          {h.shift_label}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${SEVERITY_META[h.severity].pill}`}>
                          {SEVERITY_META[h.severity].label}
                        </span>
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditHandover(h)}
                              className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-teal-700 dark:text-slate-400 dark:hover:bg-slate-800"
                              title="Edit handover"
                              aria-label="Edit handover"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteHandover(h)}
                              className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-rose-600 dark:text-slate-400 dark:hover:bg-slate-800"
                              title="Delete handover"
                              aria-label="Delete handover"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="space-y-3 p-4">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                          {t('pt.summary')}
                        </div>
                        <p dir="auto" className="mt-1 whitespace-pre-wrap text-[15px] leading-relaxed text-slate-900 dark:text-slate-100">
                          {h.summary}
                        </p>
                      </div>

                      {h.watch_outs && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 dark:border-amber-900 dark:bg-amber-950/30">
                          <div className="text-[10px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                            {t('pt.watchOuts')}
                          </div>
                          <p dir="auto" className="mt-0.5 whitespace-pre-wrap text-xs leading-relaxed text-amber-950 dark:text-amber-100">
                            {h.watch_outs}
                          </p>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-slate-800">
                        <span>
                          Signed by <strong className="text-slate-700 dark:text-slate-300">{h.author_name}</strong> ·{' '}
                          {formatDateTime(h.created_at)} ({formatTimeAgo(h.created_at)})
                        </span>
                        <div className="flex items-center gap-2">
                          {h.copied_from_id && (
                            <span className="text-[10px] text-slate-400">{t('pt.copiedFwd')}</span>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => void handleAddSummaryToHistory(h)}
                              className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200"
                              title="Append this summary as a new dated line in Basic History"
                            >
                              <BookmarkPlus className="h-3 w-3" />
                              {t('pt.addToHistory')}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* PREVIOUS / ARCHIVED HANDOVERS (collapsed compact rows) */}
              {patientHandovers.length > 1 && (
                <div className="space-y-1.5 pt-2">
                  <div className="px-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">
                    Previous Handovers ({patientHandovers.length - 1})
                  </div>
                  {patientHandovers.slice(1).map((h) => {
                    const expanded = Boolean(expandedPrevIds[h.id]);
                    return (
                      <div
                        key={h.id}
                        className="overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50/80 transition dark:border-slate-800 dark:bg-slate-900/50"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPrevIds((prev) => ({ ...prev, [h.id]: !prev[h.id] }))
                          }
                          className="flex w-full items-center gap-2.5 px-3 py-2.5 text-start"
                        >
                          <span className={`h-2 w-2 shrink-0 rounded-full ${SEVERITY_META[h.severity].dot}`} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 text-xs">
                              <span className="font-semibold text-slate-700 dark:text-slate-300" dir="ltr">
                                {formatShortDate(h.shift_date)}
                              </span>
                              <span className="truncate text-[11px] text-slate-500">
                                {h.author_name} · {formatTimeAgo(h.created_at)}
                              </span>
                            </div>
                            {!expanded && (
                              <p dir="auto" className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                                {h.summary}
                              </p>
                            )}
                          </div>
                          <span className="shrink-0 text-[10px] font-semibold text-slate-400">
                            {expanded ? 'Hide' : 'View'}
                          </span>
                        </button>

                        {expanded && (
                          <div className="space-y-2 border-t border-slate-200/70 bg-white/70 px-3.5 py-3 dark:border-slate-800 dark:bg-slate-900/70">
                            <p dir="auto" className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                              {h.summary}
                            </p>
                            {h.watch_outs && (
                              <div className="rounded-lg bg-amber-50/70 px-2.5 py-1.5 text-[11px] text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                                <strong>Watch-out:</strong>{' '}
                                <span dir="auto">{h.watch_outs}</span>
                              </div>
                            )}
                            <div className="flex items-center justify-between pt-1">
                              <span className="text-[10px] text-slate-400">
                                {h.shift_label} · {formatDateTime(h.created_at)}
                              </span>
                              {canEdit && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void handleAddSummaryToHistory(h)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200"
                                    title="Append this summary as a new dated line in Basic History"
                                  >
                                    <BookmarkPlus className="h-3 w-3" /> {t('pt.addToHistory')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditHandover(h)}
                                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-teal-700 hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-slate-800"
                                  >
                                    <Pencil className="h-3 w-3" /> {t('common.edit')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteHandover(h)}
                                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-slate-800"
                                  >
                                    <Trash2 className="h-3 w-3" /> {t('common.delete')}
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 2: LABS & OUTSIDE SCANS */}
      {tab === 'labs' && (
        <div className="space-y-3">
          {canEdit && (
            <button
              onClick={() => setShowAddReport(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-700 py-3 text-sm font-bold text-white shadow-sm hover:bg-sky-800"
            >
              <Camera className="h-4 w-4" />
              Add Lab / Snap Outside Paper Report
            </button>
          )}

          {/* Mini Trend Sparklines */}
          {patientLabs.length >= 2 && <LabTrendGrid labs={patientLabs} />}

          {/* Quick Trend Table (Egyptian Units) */}
          {patientLabs.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="border-b border-slate-100 px-3.5 py-2 text-xs font-bold text-slate-700 dark:border-slate-800 dark:text-slate-200">
                Lab Trend Table (Egyptian Units)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 dark:bg-slate-800">
                    <tr>
                      <th className="sticky left-0 bg-slate-50 px-3 py-2 dark:bg-slate-800">Date</th>
                      <th className="px-2 py-2">WBC</th>
                      <th className="px-2 py-2">ANC</th>
                      <th className="px-2 py-2">Hb</th>
                      <th className="px-2 py-2">Plt</th>
                      <th className="px-2 py-2">CRP</th>
                      <th className="px-2 py-2">Cr</th>
                      <th className="px-2 py-2">K⁺</th>
                      <th className="px-2 py-2">UA</th>
                      <th className="px-2 py-2">LDH</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono dark:divide-slate-800">
                    {patientLabs.map((l) => (
                      <tr key={l.id}>
                        <td className="sticky left-0 whitespace-nowrap bg-white px-3 py-2 font-sans dark:bg-slate-900">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {formatShortDate(l.report_date)}
                          </div>
                          <div className="text-[10px] text-sky-700 dark:text-sky-400">
                            {l.source_type === 'outside' ? l.center_name : 'In-house'}
                          </div>
                        </td>
                        {(['wbc', 'anc', 'hb', 'plt', 'crp', 'creat', 'k', 'uric', 'ldh'] as const).map((key) => {
                          const val = l[key];
                          const def = LAB_FIELDS.find((f) => f.key === key);
                          const flag = val != null ? def?.criticalCheck?.(val) : null;
                          return (
                            <td
                              key={key}
                              className={`whitespace-nowrap px-2 py-2 ${
                                flag === 'critical'
                                  ? 'font-bold text-red-700 dark:text-red-400'
                                  : flag === 'warn'
                                    ? 'font-semibold text-amber-700 dark:text-amber-300'
                                    : 'text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {val != null ? val : '—'}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="border-t border-slate-100 px-3 py-1.5 text-[10px] text-slate-500 dark:border-slate-800">
                Units: WBC/Plt ×10³/µL · ANC cells/µL · Hb g/dL · CRP mg/L · Cr/UA mg/dL · K⁺ mEq/L · LDH U/L
              </div>
            </div>
          )}

          {/* Attached Photographed Reports */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Reports & Photographed Papers ({patientReports.length})
            </div>
            {patientReports.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900">
                No outside reports attached yet. Tap the button above to snap or upload paper labs, CT/MRI, or Echo sheets.
              </div>
            ) : (
              patientReports.map((rep) => (
                <ReportCard
                  key={rep.id}
                  report={rep}
                  reportPhotos={photos
                    .filter((ph) => ph.report_id === rep.id)
                    .sort((a, b) => a.page_order - b.page_order)}
                  onOpenPhoto={(list, index) =>
                    setViewer({ photos: list, index, title: `${rep.title} (${rep.center_name})` })
                  }
                />
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: TASKS */}
      {tab === 'tasks' && (
        <div className="space-y-3">
          {canEdit && (
            <button
              type="button"
              onClick={() => setShowChecklists(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-teal-300 bg-teal-50 py-2.5 text-xs font-bold text-teal-900 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200"
            >
              <ListChecks className="h-4 w-4" />
              {t('pt.checklists')} (FN / Transfusion / IT Chemo / Admission)
            </button>
          )}
          {canEdit && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!tkTitle.trim()) return;
                await addTask({
                  patient_id: patient.id,
                  title: tkTitle,
                  owner_name: tkOwner || user?.display_name || 'On-Call',
                  priority: tkPriority,
                  due_shift_date: todayISO(),
                });
                setTkTitle('');
              }}
              className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <input
                dir="auto"
                required
                value={tkTitle}
                onChange={(e) => setTkTitle(e.target.value)}
                placeholder="Add shift task (e.g. Repeat K+ at 22:00, give Plt unit)…"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <div className="flex gap-2">
                <select
                  value={tkPriority}
                  onChange={(e) => setTkPriority(e.target.value as TaskPriority)}
                  className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="urgent">Urgent</option>
                  <option value="normal">Normal</option>
                  <option value="routine">Routine</option>
                </select>
                <input
                  value={tkOwner}
                  onChange={(e) => setTkOwner(e.target.value)}
                  placeholder="Owner"
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white"
                >
                  Add
                </button>
              </div>
            </form>
          )}

          {patientTasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900">
              No tasks for this patient.
            </div>
          ) : (
            <div className="space-y-2">
              {patientTasks.map((t) => (
                <div
                  key={t.id}
                  className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <button
                    disabled={!canEdit}
                    onClick={() => void toggleTask(t.id)}
                    className="mt-0.5 text-teal-700 dark:text-teal-400"
                  >
                    {t.is_done ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ) : (
                      <Circle className="h-5 w-5" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap gap-1.5">
                      {t.priority === 'urgent' && !t.is_done && (
                        <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                          Urgent
                        </span>
                      )}
                      {t.carried_over && !t.is_done && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                          Carried over
                        </span>
                      )}
                    </div>
                    <p
                      dir="auto"
                      className={`text-sm font-medium ${
                        t.is_done ? 'text-slate-400 line-through' : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {t.title}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {t.owner_name} · Shift {formatShortDate(t.due_shift_date)}
                      {t.is_done && t.done_by ? ` · Done by ${t.done_by}` : ''}
                    </p>
                  </div>
                  {canEdit && (
                    <button
                      onClick={() => void deleteTask(t.id)}
                      className="rounded-lg p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: PROTOCOL, FLAGS & AUDIT */}
      {tab === 'protocol' && (
        <div className="space-y-3">
          {/* Chemo Protocol Editor */}
          <form
            onSubmit={handleSaveProtocol}
            className="space-y-2.5 rounded-2xl border border-purple-200 bg-white p-4 shadow-sm dark:border-purple-900 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-sm font-bold text-purple-900 dark:text-purple-200">
                <Syringe className="h-4 w-4" />
                Active Chemo Protocol
              </div>
              {activeProtocol && (
                <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[11px] font-bold text-purple-900 dark:bg-purple-950 dark:text-purple-200">
                  Cycle {activeProtocol.cycle_number} · Day {calcCycleDay(activeProtocol.cycle_start_date)}
                </span>
              )}
            </div>
            <input
              disabled={!canEdit}
              value={prName}
              onChange={(e) => setPrName(e.target.value)}
              placeholder="e.g. ALL-HR Consolidation, COPADM-1"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">Cycle #</label>
                <input
                  disabled={!canEdit}
                  type="number"
                  min={1}
                  value={prCycle}
                  onChange={(e) => setPrCycle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">Start Date</label>
                <input
                  disabled={!canEdit}
                  type="date"
                  value={prStart}
                  onChange={(e) => setPrStart(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">Next Due</label>
                <input
                  disabled={!canEdit}
                  type="date"
                  value={prNext}
                  onChange={(e) => setPrNext(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>
            <textarea
              disabled={!canEdit}
              dir="auto"
              rows={2}
              value={prNotes}
              onChange={(e) => setPrNotes(e.target.value)}
              placeholder="Holds, dose reductions, Rasburicase, Methotrexate notes…"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            {canEdit && (
              <button
                type="submit"
                className="w-full rounded-xl bg-purple-700 py-2 text-xs font-bold text-white hover:bg-purple-800"
              >
                Save Protocol
              </button>
            )}
          </form>

          {/* Edit Urgent Flags & Profile */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                {t('pt.infoAndFlags')}
              </div>
              {canEdit && !editMeta && (
                <button
                  onClick={startEditMeta}
                  className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-200"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  {t('common.edit')}
                </button>
              )}
            </div>

            {editMeta ? (
              <form onSubmit={handleSaveMeta} className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">
                      Short Name / Initials *
                    </label>
                    <input
                      required
                      value={mName}
                      onChange={(e) => setMName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">
                      MRN *
                    </label>
                    <input
                      required
                      value={mMrn}
                      onChange={(e) => setMMrn(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">Age</label>
                    <input
                      value={mAge}
                      onChange={(e) => setMAge(e.target.value)}
                      placeholder="6y / 8m"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">Sex</label>
                    <div className="grid grid-cols-2 gap-1">
                      {(['M', 'F'] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setMSex(s)}
                          className={`rounded-lg border py-1.5 text-xs font-bold ${
                            mSex === s
                              ? 'border-teal-600 bg-teal-50 text-teal-900 dark:bg-teal-950 dark:text-teal-200'
                              : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div>
                  <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">
                    Diagnosis *
                  </label>
                  <input
                    required
                    dir="auto"
                    value={mDx}
                    onChange={(e) => setMDx(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {URGENT_FLAGS.map((f) => {
                    const active = mFlags.includes(f.id);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() =>
                          setMFlags((prev) =>
                            prev.includes(f.id) ? prev.filter((x) => x !== f.id) : [...prev, f.id]
                          )
                        }
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                          active
                            ? f.chip
                            : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="tel"
                    inputMode="tel"
                    value={mPhone}
                    onChange={(e) => setMPhone(e.target.value)}
                    placeholder="Phone (010...)"
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <input
                    dir="auto"
                    value={mAddress}
                    onChange={(e) => setMAddress(e.target.value)}
                    placeholder="Residency / Address"
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={mBg}
                    onChange={(e) => setMBg(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {BLOOD_GROUPS.map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    inputMode="decimal"
                    dir="ltr"
                    value={mWt}
                    onChange={(e) => setMWt(e.target.value)}
                    placeholder="Wt kg"
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    dir="ltr"
                    value={mBsa}
                    onChange={(e) => setMBsa(e.target.value)}
                    placeholder="BSA m²"
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <input
                  value={mAllergies}
                  onChange={(e) => setMAllergies(e.target.value)}
                  placeholder="Allergies"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <input
                  value={mThresh}
                  onChange={(e) => setMThresh(e.target.value)}
                  placeholder="Transfusion thresholds"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditMeta(false)}
                    className="flex-1 rounded-xl border border-slate-300 py-2 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 rounded-xl bg-teal-700 py-2 text-xs font-bold text-white"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                <div>
                  <strong>Phone:</strong> {patient.phone || '—'}
                </div>
                <div dir="auto">
                  <strong>Residency / Address:</strong> {patient.address || '—'}
                </div>
                <div>
                  <strong>Allergies:</strong> {patient.allergies}
                </div>
                <div>
                  <strong>Transfusion Targets:</strong> {patient.transfusion_thresholds}
                </div>
              </div>
            )}
          </div>

          {/* Transfer History */}
          {patientTransfers.length > 0 && (
            <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Transfer History
              </div>
              {patientTransfers.map((tr) => (
                <div key={tr.id} className="text-xs">
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {SUB_UNIT_MAP[tr.from_unit].short} → {SUB_UNIT_MAP[tr.to_unit].short}
                  </span>{' '}
                  — {tr.reason}
                  <div className="text-[11px] text-slate-500">
                    {tr.actor_name} · {formatDateTime(tr.created_at)}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Audit Log */}
          <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
              <Clock className="h-3.5 w-3.5" /> Audit Trail
            </div>
            {patientAudit.map((au) => (
              <div key={au.id} className="border-b border-slate-100 pb-1.5 text-xs last:border-0 last:pb-0 dark:border-slate-800">
                <div className="text-slate-800 dark:text-slate-200">{au.summary}</div>
                <div className="text-[11px] text-slate-500">
                  {au.actor_name} · {formatDateTime(au.created_at)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {showAddReport && (
        <PhotoReportModal
          patientId={patient.id}
          patientName={patient.short_name}
          onClose={() => setShowAddReport(false)}
        />
      )}

      {viewer && (
        <PhotoViewerModal
          photos={viewer.photos}
          initialIndex={viewer.index}
          title={viewer.title}
          onClose={() => setViewer(null)}
        />
      )}

      {showCalcs && (
        <CalculatorsModal
          patient={patient}
          latestLab={patientLabs[0]}
          onClose={() => setShowCalcs(false)}
        />
      )}

      {showChecklists && (
        <ChecklistsModal
          patientId={patient.id}
          patientName={patient.short_name}
          onClose={() => setShowChecklists(false)}
        />
      )}
    </div>
  );
}

function LabTrendGrid({ labs }: { labs: LabEntry[] }) {
  const chrono = [...labs].reverse();
  const series = (
    [
      { key: 'anc', label: 'ANC', unit: 'cells/µL', color: '#0f766e' },
      { key: 'hb', label: 'Hb', unit: 'g/dL', color: '#be123c' },
      { key: 'plt', label: 'Plt', unit: '×10³', color: '#4338ca' },
      { key: 'crp', label: 'CRP', unit: 'mg/L', color: '#b45309' },
    ] as const
  )
    .map((s) => {
      const pts = chrono
        .filter((l) => l[s.key] != null)
        .map((l) => ({ date: l.report_date, val: Number(l[s.key]) }));
      return { ...s, pts };
    })
    .filter((s) => s.pts.length >= 2);

  if (series.length === 0) return null;

  return (
    <div className="grid grid-cols-2 gap-2">
      {series.map((s) => {
        const vals = s.pts.map((p) => p.val);
        const min = Math.min(...vals);
        const max = Math.max(...vals);
        const span = max - min || 1;
        const w = 120;
        const h = 34;
        const points = s.pts
          .map((p, idx) => {
            const x = (idx / Math.max(1, s.pts.length - 1)) * (w - 8) + 4;
            const y = h - 4 - ((p.val - min) / span) * (h - 8);
            return `${x},${y}`;
          })
          .join(' ');
        const latest = vals[vals.length - 1];
        const prev = vals[vals.length - 2];
        const delta = latest - prev;

        return (
          <div
            key={s.key}
            className="rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-baseline justify-between">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                {s.label}
              </span>
              <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                {latest}{' '}
                <span className="text-[10px] font-normal text-slate-500">
                  {delta >= 0 ? `▲` : `▼`}
                </span>
              </span>
            </div>
            <svg viewBox={`0 0 ${w} ${h}`} className="mt-1 h-9 w-full overflow-visible">
              <polyline
                fill="none"
                stroke={s.color}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={points}
              />
            </svg>
            <div className="flex justify-between text-[9px] text-slate-400">
              <span>{formatShortDate(s.pts[0].date)}</span>
              <span>{s.unit}</span>
              <span>{formatShortDate(s.pts[s.pts.length - 1].date)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ReportCard({
  report,
  reportPhotos,
  onOpenPhoto,
}: {
  report: ClinicalReport;
  reportPhotos: ReportPhoto[];
  onOpenPhoto: (list: ReportPhoto[], index: number) => void;
}) {
  return (
    <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-900 dark:bg-sky-950 dark:text-sky-200">
              {REPORT_TYPE_MAP[report.report_type]?.label || report.report_type}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              {formatShortDate(report.report_date)} · {report.center_name}
            </span>
          </div>
          <div className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
            {report.title}
          </div>
        </div>
        {reportPhotos.length > 0 && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
            <FileImage className="h-3.5 w-3.5" />
            {reportPhotos.length}
          </span>
        )}
      </div>

      {report.notes && (
        <p dir="auto" className="text-xs text-slate-600 dark:text-slate-300">
          {report.notes}
        </p>
      )}

      {reportPhotos.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {reportPhotos.map((ph, idx) => (
            <PhotoThumb
              key={ph.id}
              photo={ph}
              pageNumber={idx + 1}
              onClick={() => onOpenPhoto(reportPhotos, idx)}
            />
          ))}
        </div>
      )}

      <div className="text-[11px] text-slate-400">
        Added by {report.created_by} · {formatDateTime(report.created_at)}
      </div>
    </div>
  );
}

function PhotoThumb({
  photo,
  pageNumber,
  onClick,
}: {
  photo: ReportPhoto;
  pageNumber: number;
  onClick: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let revoke: string | null = null;
    let cancelled = false;
    (async () => {
      const b = photo.local_thumb_blob || photo.local_blob;
      if (b) {
        const u = URL.createObjectURL(b);
        revoke = u;
        if (!cancelled) setUrl(u);
        return;
      }
      if (photo.thumb_path || photo.storage_path) {
        const signed = await getSignedPhotoUrl(photo.thumb_path || photo.storage_path!);
        if (!cancelled) setUrl(signed);
      }
    })();
    return () => {
      cancelled = true;
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, [photo]);

  return (
    <button
      onClick={onClick}
      className="relative h-24 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
    >
      {url ? (
        <img src={url} alt={`Page ${pageNumber}`} className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full items-center justify-center text-[10px] text-slate-400">
          Cloud
        </div>
      )}
      <span className="absolute bottom-0 inset-x-0 bg-black/60 py-0.5 text-center text-[9px] font-semibold text-white">
        Page {pageNumber}
        {!photo.uploaded && ' · Local'}
      </span>
    </button>
  );
}
