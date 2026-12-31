import { X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { BLOOD_GROUPS, SEVERITY_META, SUB_UNITS, URGENT_FLAGS } from '../lib/constants';
import { todayISO } from '../lib/dates';
import { parseClinicalNumber, validateClinicalValue } from '../lib/numeric';
import { findDuplicateMrn } from '../lib/patients';
import type { Severity, SubUnit, UrgentFlag } from '../types/clinical';
import { VoiceTextarea } from './VoiceTextarea';

interface NewPatientModalProps {
  onClose: () => void;
  onCreated: (patientId: string) => void;
}

export function NewPatientModal({ onClose, onCreated }: NewPatientModalProps) {
  const { createPatient, patients, notify } = useApp();
  const [shortName, setShortName] = useState('');
  const [mrn, setMrn] = useState('');
  const [ageLabel, setAgeLabel] = useState('');
  const [sex, setSex] = useState<'M' | 'F'>('M');
  const [diagnosis, setDiagnosis] = useState('');
  const [subUnit, setSubUnit] = useState<SubUnit>('ward');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [severity, setSeverity] = useState<Severity>('watcher');
  const [bloodGroup, setBloodGroup] = useState('Pending');
  const [allergies, setAllergies] = useState('');
  const [thresholds, setThresholds] = useState('');
  const [basicHistory, setBasicHistory] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [bsa, setBsa] = useState('');
  const [flags, setFlags] = useState<UrgentFlag[]>([]);
  const [protocolName, setProtocolName] = useState('');
  const [cycleNum, setCycleNum] = useState('1');
  const [cycleStart, setCycleStart] = useState(todayISO());
  const [summary, setSummary] = useState('');
  const [watchOuts, setWatchOuts] = useState('');
  const [saving, setSaving] = useState(false);

  const duplicatePatient = useMemo(
    () => findDuplicateMrn(patients, mrn),
    [mrn, patients]
  );

  const wtParsed = useMemo(() => parseClinicalNumber(weightKg), [weightKg]);
  const bsaParsed = useMemo(() => parseClinicalNumber(bsa), [bsa]);
  const wtCheck = useMemo(
    () => (wtParsed.ok ? validateClinicalValue('weight_kg', wtParsed.value) : { level: 'block' as const, message: wtParsed.message }),
    [wtParsed]
  );
  const bsaCheck = useMemo(
    () => (bsaParsed.ok ? validateClinicalValue('bsa', bsaParsed.value) : { level: 'block' as const, message: bsaParsed.message }),
    [bsaParsed]
  );

  const toggleFlag = (f: UrgentFlag) => {
    setFlags((prev) => (prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shortName.trim() || !mrn.trim() || !diagnosis.trim()) return;
    if (wtCheck.level === 'block') {
      notify(wtCheck.message || 'Invalid weight.', 'error');
      return;
    }
    if (bsaCheck.level === 'block') {
      notify(bsaCheck.message || 'Invalid BSA.', 'error');
      return;
    }
    if (wtCheck.level === 'extreme' || bsaCheck.level === 'extreme') {
      const msgs = [wtCheck.level === 'extreme' ? wtCheck.message : '', bsaCheck.level === 'extreme' ? bsaCheck.message : '']
        .filter(Boolean)
        .join('\n');
      if (!window.confirm(`${msgs}\n\nSave anyway?`)) return;
    }
    if (duplicatePatient) {
      const statusTxt = duplicatePatient.status === 'discharged' ? 'Archived' : 'Active';
      if (
        !window.confirm(
          `MRN ${mrn.trim()} already exists (${duplicatePatient.short_name} — ${statusTxt}). Create a duplicate record anyway?`
        )
      ) {
        return;
      }
    }
    setSaving(true);
    try {
      const pt = await createPatient({
        mrn,
        short_name: shortName,
        age_label: ageLabel || '—',
        sex,
        diagnosis,
        sub_unit: subUnit,
        phone,
        address,
        severity,
        blood_group: bloodGroup,
        allergies,
        flags,
        transfusion_thresholds: thresholds,
        basic_history: basicHistory,
        weight_kg: wtParsed.ok ? wtParsed.value : null,
        bsa: bsaParsed.ok ? bsaParsed.value : null,
        protocol_name: protocolName,
        cycle_number: Number.parseInt(cycleNum, 10) || 1,
        cycle_start_date: cycleStart,
        initial_summary: summary,
        initial_watch_outs: watchOuts,
      });
      onCreated(pt.id);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Admit New Patient</h2>
            <p className="text-[11px] text-amber-700 dark:text-amber-300">
              Privacy: use short name/initials + MRN (no National ID).
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Short Name / Initials *
              </label>
              <input
                required
                value={shortName}
                onChange={(e) => setShortName(e.target.value)}
                placeholder="e.g. Omar A."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                MRN *
              </label>
              <input
                required
                value={mrn}
                onChange={(e) => setMrn(e.target.value)}
                placeholder="2026-1305"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          {duplicatePatient && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
              <span>
                MRN already used by <strong>{duplicatePatient.short_name}</strong> (
                {duplicatePatient.status === 'discharged' ? 'Archived' : 'Active'}).
              </span>
              <button
                type="button"
                onClick={() => onCreated(duplicatePatient.id)}
                className="shrink-0 rounded-lg bg-amber-700 px-2.5 py-1 text-[11px] font-bold text-white"
              >
                Open
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Age
              </label>
              <input
                value={ageLabel}
                onChange={(e) => setAgeLabel(e.target.value)}
                placeholder="6y / 8m"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Sex
              </label>
              <div className="grid grid-cols-2 gap-1">
                {(['M', 'F'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSex(s)}
                    className={`rounded-xl border py-2 text-xs font-bold ${
                      sex === s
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Follow-Up Phone
              </label>
              <input
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="010 1234 5678"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Residency / Address
              </label>
              <input
                dir="auto"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="e.g. Mansoura, Dakahlia"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Diagnosis *
            </label>
            <input
              required
              dir="auto"
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="e.g. Pre-B ALL (High Risk), Wilms Tumor"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          {/* Sub-unit & Severity */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Sub-Unit
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {SUB_UNITS.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setSubUnit(u.id)}
                  className={`rounded-xl border py-2 text-[11px] font-semibold ${
                    subUnit === u.id
                      ? u.color + ' border-transparent'
                      : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {u.short}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Illness Severity (I-PASS)
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['unstable', 'watcher', 'stable'] as Severity[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSeverity(s)}
                  className={`rounded-xl border py-2 text-xs font-bold ${
                    severity === s
                      ? SEVERITY_META[s].pill + ' ring-2 ring-offset-1'
                      : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {SEVERITY_META[s].emoji} {SEVERITY_META[s].label}
                </button>
              ))}
            </div>
          </div>

          {/* Urgent Flags */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Urgent Hem/Onc Flags
            </label>
            <div className="flex flex-wrap gap-1.5">
              {URGENT_FLAGS.map((f) => {
                const active = flags.includes(f.id);
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => toggleFlag(f.id)}
                    className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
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
          </div>

          {/* Blood group / Weight / BSA */}
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Blood Group
              </label>
              <select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Wt (kg)
              </label>
              <input
                type="text"
                inputMode="decimal"
                dir="ltr"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                placeholder="22.5"
                className={`w-full rounded-xl border px-3 py-2 text-sm dark:bg-slate-800 dark:text-white ${
                  wtCheck.level === 'block'
                    ? 'border-red-500'
                    : wtCheck.level === 'extreme'
                      ? 'border-amber-500'
                      : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {wtCheck.level !== 'ok' && (
                <p className={`mt-0.5 text-[10px] font-semibold ${wtCheck.level === 'block' ? 'text-red-600' : 'text-amber-700'}`}>
                  {wtCheck.message}
                </p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                BSA (m²)
              </label>
              <input
                type="text"
                inputMode="decimal"
                dir="ltr"
                value={bsa}
                onChange={(e) => setBsa(e.target.value)}
                placeholder="0.86"
                className={`w-full rounded-xl border px-3 py-2 text-sm dark:bg-slate-800 dark:text-white ${
                  bsaCheck.level === 'block'
                    ? 'border-red-500'
                    : bsaCheck.level === 'extreme'
                      ? 'border-amber-500'
                      : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {bsaCheck.level !== 'ok' && (
                <p className={`mt-0.5 text-[10px] font-semibold ${bsaCheck.level === 'block' ? 'text-red-600' : 'text-amber-700'}`}>
                  {bsaCheck.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Allergies
              </label>
              <input
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
                placeholder="None known"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Transfusion Targets
              </label>
              <input
                value={thresholds}
                onChange={(e) => setThresholds(e.target.value)}
                placeholder="Plt < 10, Hb < 7"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          {/* Optional Chemo Protocol */}
          <div className="space-y-2 rounded-2xl border border-purple-200 bg-purple-50/50 p-3 dark:border-purple-900 dark:bg-purple-950/20">
            <div className="text-xs font-bold text-purple-900 dark:text-purple-200">
              Active Chemo Protocol (optional)
            </div>
            <input
              value={protocolName}
              onChange={(e) => setProtocolName(e.target.value)}
              placeholder="e.g. ALL-HR Protocol M"
              className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-sm dark:border-purple-800 dark:bg-slate-900 dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                value={cycleNum}
                onChange={(e) => setCycleNum(e.target.value)}
                placeholder="Cycle #"
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-sm dark:border-purple-800 dark:bg-slate-900 dark:text-white"
              />
              <input
                type="date"
                value={cycleStart}
                onChange={(e) => setCycleStart(e.target.value)}
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-sm dark:border-purple-800 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Optional Basic History */}
          <VoiceTextarea
            label="Basic History (optional)"
            value={basicHistory}
            onChange={setBasicHistory}
            rows={2}
            placeholder="Presentation, biopsy/BM, baseline Echo, G6PD, past major events…"
          />

          {/* Optional Initial Handover */}
          <VoiceTextarea
            label="Initial Patient Summary (I-PASS)"
            value={summary}
            onChange={setSummary}
            rows={2}
            placeholder="Brief admission picture (English or Arabic notes OK)…"
          />
          <VoiceTextarea
            label="Watch-outs / Contingencies"
            value={watchOuts}
            onChange={setWatchOuts}
            rows={2}
            placeholder="If fever ≥38°C -> cultures + Cefepime…"
          />

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-teal-700 py-3 text-sm font-bold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save Patient to Board'}
          </button>
        </form>
      </div>
    </div>
  );
}
