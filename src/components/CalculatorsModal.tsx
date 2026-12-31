import { Calculator, Save, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  assessTlsRisk,
  calculateAnc,
  calculateBsa,
  calculateCorrectedCalcium,
  calculateEgfr,
  calculatePrbcVolume,
  calculateUrineOutput,
  HYPERLEUKOCYTOSIS_NOTE,
  parseClinicalNumber,
  parseNumeric,
  TLS_FEATURES,
  TLS_GUIDANCE,
  validateClinicalValue,
  type AlbuminUnit,
  type CalciumUnit,
  type CreatinineUnit,
  type TlsFeatureId,
  type WbcUnit,
} from '../lib/calculators';
import { ANTIMICROBIAL_REGIMENS, calculateAntimicrobialDose } from '../lib/medications';
import type { LabEntry, Patient } from '../types/clinical';
import { En } from './En';

type CalcTab = 'anc' | 'bsa' | 'abx' | 'fluids' | 'labs' | 'tls';

interface CalculatorsModalProps {
  patient?: Patient;
  latestLab?: LabEntry;
  onClose: () => void;
}

const TONE_BOX: Record<string, string> = {
  ok: 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-100',
  warning: 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100',
  critical: 'border-red-300 bg-red-50 text-red-950 dark:border-red-800 dark:bg-red-950/50 dark:text-red-100',
  info: 'border-sky-300 bg-sky-50 text-sky-950 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-100',
};

export function CalculatorsPanel({
  patient,
  latestLab,
  embedded = false,
  onClose,
}: {
  patient?: Patient;
  latestLab?: LabEntry;
  embedded?: boolean;
  onClose?: () => void;
}) {
  const { updatePatient, canEdit, notify } = useApp();
  const [tab, setTab] = useState<CalcTab>('anc');

  // Shared weight & height pre-filled from patient when opened on a patient card
  const [weight, setWeight] = useState(patient?.weight_kg != null ? String(patient.weight_kg) : '');
  const [height, setHeight] = useState('');

  // ANC
  const [wbc, setWbc] = useState(latestLab?.wbc != null ? String(latestLab.wbc) : '');
  const [wbcUnit, setWbcUnit] = useState<WbcUnit>('k');
  const [segs, setSegs] = useState(latestLab?.neut_pct != null ? String(latestLab.neut_pct) : '');
  const [bands, setBands] = useState('');

  // Abx
  const [abxId, setAbxId] = useState('cefepime');

  // PRBC & Urine output
  const [prbcDose, setPrbcDose] = useState('10');
  const [uoHours, setUoHours] = useState('6');
  const [uoMl, setUoMl] = useState('');
  const [intakeMl, setIntakeMl] = useState('');

  // Corrected Ca & eGFR
  const [totalCa, setTotalCa] = useState(latestLab?.ca != null ? String(latestLab.ca) : '');
  const [caUnit, setCaUnit] = useState<CalciumUnit>('mgdl');
  const [albumin, setAlbumin] = useState('');
  const [albUnit, setAlbUnit] = useState<AlbuminUnit>('gdl');
  const [creat, setCreat] = useState(latestLab?.creat != null ? String(latestLab.creat) : '');
  const [creatUnit, setCreatUnit] = useState<CreatinineUnit>('mgdl');

  // TLS screening
  const [tlsSel, setTlsSel] = useState<TlsFeatureId[]>(() => {
    const auto: TlsFeatureId[] = [];
    if (patient?.diagnosis && /burkitt|b-all/i.test(patient.diagnosis)) auto.push('high-disease');
    if (latestLab?.wbc != null && latestLab.wbc >= 100) auto.push('high-wbc');
    else if (latestLab?.wbc != null && latestLab.wbc >= 25) auto.push('int-wbc-ldh');
    if (
      (latestLab?.uric != null && latestLab.uric >= 8) ||
      (latestLab?.k != null && latestLab.k >= 5.5) ||
      (latestLab?.po4 != null && latestLab.po4 >= 6.5)
    ) {
      auto.push('high-labs');
    }
    return auto;
  });

  const wbcParsed = useMemo(() => parseClinicalNumber(wbc), [wbc]);
  const segsParsed = useMemo(() => parseClinicalNumber(segs), [segs]);
  const bandsParsed = useMemo(() => parseClinicalNumber(bands), [bands]);
  const wtParsed = useMemo(() => parseClinicalNumber(weight), [weight]);
  const htParsed = useMemo(() => parseClinicalNumber(height), [height]);

  const wbcCheck = useMemo(
    () =>
      wbcParsed.ok
        ? validateClinicalValue(wbcUnit === 'k' ? 'wbc_k' : 'wbc_cells', wbcParsed.value)
        : { level: 'block' as const, message: wbcParsed.message },
    [wbcParsed, wbcUnit]
  );
  const wtCheck = useMemo(
    () =>
      wtParsed.ok
        ? validateClinicalValue('weight_kg', wtParsed.value)
        : { level: 'block' as const, message: wtParsed.message },
    [wtParsed]
  );
  const htCheck = useMemo(
    () =>
      htParsed.ok
        ? validateClinicalValue('height_cm', htParsed.value)
        : { level: 'block' as const, message: htParsed.message },
    [htParsed]
  );

  const ancRes = useMemo(
    () =>
      wbcCheck.level === 'block' || !segsParsed.ok || !bandsParsed.ok
        ? ({ ok: false, code: 'wbc' } as const)
        : calculateAnc({
            wbc: wbcParsed.ok ? wbcParsed.value : null,
            unit: wbcUnit,
            segs: segsParsed.value,
            bands: bandsParsed.value,
          }),
    [bandsParsed, segsParsed, wbcCheck.level, wbcParsed, wbcUnit]
  );

  const bsaRes = useMemo(
    () =>
      wtCheck.level === 'block' || htCheck.level === 'block'
        ? ({ ok: false, code: 'weight' } as const)
        : calculateBsa({
            weightKg: wtParsed.ok ? wtParsed.value : null,
            heightCm: htParsed.ok ? htParsed.value : null,
          }),
    [htCheck.level, htParsed, wtCheck.level, wtParsed]
  );

  const abxRes = useMemo(
    () =>
      wtCheck.level === 'block'
        ? ({ ok: false, code: 'weight' } as const)
        : calculateAntimicrobialDose(abxId, wtParsed.ok ? wtParsed.value : null),
    [abxId, wtCheck.level, wtParsed]
  );

  const prbcRes = useMemo(
    () => calculatePrbcVolume({ weightKg: parseNumeric(weight), doseMlPerKg: parseNumeric(prbcDose) }),
    [prbcDose, weight]
  );

  const uoRes = useMemo(
    () =>
      calculateUrineOutput({
        weightKg: parseNumeric(weight),
        hours: parseNumeric(uoHours),
        urineMl: parseNumeric(uoMl),
        intakeMl: parseNumeric(intakeMl),
      }),
    [intakeMl, uoHours, uoMl, weight]
  );

  const caRes = useMemo(
    () =>
      calculateCorrectedCalcium({
        totalCa: parseNumeric(totalCa),
        caUnit,
        albumin: parseNumeric(albumin),
        albuminUnit: albUnit,
      }),
    [albUnit, albumin, caUnit, totalCa]
  );

  const egfrRes = useMemo(
    () =>
      calculateEgfr({
        heightCm: parseNumeric(height),
        creatinine: parseNumeric(creat),
        unit: creatUnit,
      }),
    [creat, creatUnit, height]
  );

  const tlsLevel = useMemo(() => assessTlsRisk(tlsSel), [tlsSel]);
  const tlsGuide = TLS_GUIDANCE[tlsLevel];

  const handleSaveBsaToPatient = async () => {
    if (!patient || !bsaRes.ok) return;
    await updatePatient(
      patient.id,
      {
        weight_kg: bsaRes.weightKg,
        bsa: Number(bsaRes.mosteller.toFixed(2)),
      },
      `Updated Wt ${bsaRes.weightKg} kg / BSA ${bsaRes.mosteller.toFixed(2)} m² via calculator`
    );
    notify('Saved weight & BSA to patient card', 'success');
  };

  return (
    <div
      className={
        embedded
          ? 'flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900'
          : 'flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:bg-slate-900'
      }
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <Calculator className="h-5 w-5 text-teal-600" />
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Bedside Calculators
            </h2>
            <En className="text-[11px] text-slate-500">
              {patient ? `Pre-filled from ${patient.short_name}` : 'Verify doses with local protocol'}
            </En>
          </div>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

        {/* Calc Pills */}
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
          {(
            [
              ['anc', 'ANC'],
              ['bsa', 'BSA & Fluids'],
              ['abx', 'FN Antibiotics'],
              ['fluids', 'PRBC / UO'],
              ['labs', 'Ca / eGFR'],
              ['tls', 'TLS Risk'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                tab === id
                  ? 'bg-teal-700 text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4" dir="ltr">
          {/* Shared weight / height quick bar for relevant tabs */}
          {(tab === 'bsa' || tab === 'abx' || tab === 'fluids' || tab === 'labs') && (
            <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/70">
              <div>
                <label className="mb-0.5 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Weight (kg)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                  placeholder="22.5"
                  className={`w-full rounded-lg border bg-white px-2.5 py-1.5 font-mono text-sm dark:bg-slate-900 dark:text-white ${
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
                <label className="mb-0.5 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Height (cm)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  value={height}
                  onChange={(e) => setHeight(e.target.value)}
                  placeholder="115"
                  className={`w-full rounded-lg border bg-white px-2.5 py-1.5 font-mono text-sm dark:bg-slate-900 dark:text-white ${
                    htCheck.level === 'block'
                      ? 'border-red-500'
                      : htCheck.level === 'extreme'
                        ? 'border-amber-500'
                        : 'border-slate-300 dark:border-slate-700'
                  }`}
                />
                {htCheck.level !== 'ok' && (
                  <p className={`mt-0.5 text-[10px] font-semibold ${htCheck.level === 'block' ? 'text-red-600' : 'text-amber-700'}`}>
                    {htCheck.message}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* ANC */}
          {tab === 'anc' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {(['k', 'cells'] as const).map((u) => (
                  <button
                    key={u}
                    onClick={() => setWbcUnit(u)}
                    className={`rounded-xl border py-2 text-xs font-bold ${
                      wbcUnit === u
                        ? 'border-teal-600 bg-teal-50 text-teal-900 dark:bg-teal-950 dark:text-teal-200'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {u === 'k' ? '×10³/µL (e.g. 2.4)' : 'cells/µL (e.g. 2400)'}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-0.5 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    WBC
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    dir="ltr"
                    value={wbc}
                    onChange={(e) => setWbc(e.target.value)}
                    placeholder={wbcUnit === 'k' ? '2.4' : '2400'}
                    className={`w-full rounded-lg border px-2.5 py-2 font-mono text-sm dark:bg-slate-800 dark:text-white ${
                      wbcCheck.level === 'block'
                        ? 'border-red-500'
                        : wbcCheck.level === 'extreme'
                          ? 'border-amber-500'
                          : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                  {wbcCheck.level !== 'ok' && (
                    <p className={`mt-0.5 text-[10px] font-semibold ${wbcCheck.level === 'block' ? 'text-red-600' : 'text-amber-700'}`}>
                      {wbcCheck.message}
                    </p>
                  )}
                </div>
                <div>
                  <label className="mb-0.5 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    % Segs
                  </label>
                  <input
                    inputMode="decimal"
                    value={segs}
                    onChange={(e) => setSegs(e.target.value)}
                    placeholder="18"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    % Bands (opt)
                  </label>
                  <input
                    inputMode="decimal"
                    value={bands}
                    onChange={(e) => setBands(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>
              {ancRes.ok ? (
                <div className={`space-y-1.5 rounded-2xl border p-4 ${TONE_BOX[ancRes.tone]}`}>
                  <div className="font-mono text-3xl font-extrabold">
                    {ancRes.anc.toLocaleString()} <span className="text-sm font-semibold">cells/µL</span>
                  </div>
                  <div className="text-xs font-bold">{ancRes.label}</div>
                  <div className="font-mono text-[11px] opacity-80">
                    {ancRes.wbcCells.toLocaleString()} × ({ancRes.pct}%) ÷ 100
                  </div>
                  {ancRes.hyperleukocytosis && (
                    <div className="mt-2 rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-bold text-white">
                      {HYPERLEUKOCYTOSIS_NOTE}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-500">Enter WBC and % Neutrophils (segs) to calculate ANC.</p>
              )}
            </div>
          )}

          {/* BSA & Fluids */}
          {tab === 'bsa' && (
            <div className="space-y-3">
              {bsaRes.ok ? (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-2xl border border-teal-300 bg-teal-50 p-3.5 dark:border-teal-800 dark:bg-teal-950/50">
                      <div className="text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                        Mosteller BSA
                      </div>
                      <div className="font-mono text-2xl font-extrabold text-teal-950 dark:text-white">
                        {bsaRes.mosteller.toFixed(2)} m²
                      </div>
                      <div className="text-[10px] text-slate-500">Haycock: {bsaRes.haycock.toFixed(2)} m²</div>
                    </div>
                    <div className="rounded-2xl border border-sky-300 bg-sky-50 p-3.5 dark:border-sky-800 dark:bg-sky-950/50">
                      <div className="text-[11px] font-semibold text-sky-800 dark:text-sky-300">
                        4-2-1 Maintenance
                      </div>
                      <div className="font-mono text-2xl font-extrabold text-sky-950 dark:text-white">
                        {Math.round(bsaRes.maintenanceMlHr)} mL/h
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {Math.round(bsaRes.maintenanceMlHr * 24)} mL/day
                      </div>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs dark:border-amber-800 dark:bg-amber-950/40">
                    <div className="font-bold text-amber-950 dark:text-amber-200">
                      TLS Hyperhydration (2–3 L/m²/day, NO K⁺)
                    </div>
                    <div className="mt-1 font-mono text-base font-extrabold text-amber-900 dark:text-amber-100">
                      {Math.round(bsaRes.tlsLowMlHr)} – {Math.round(bsaRes.tlsHighMlHr)} mL/h
                    </div>
                  </div>
                  {(bsaRes.infantFlag || bsaRes.bsaCapFlag) && (
                    <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                      {bsaRes.infantFlag && 'Weight <10 kg: many protocols dose by mg/kg instead of BSA. '}
                      {bsaRes.bsaCapFlag && 'BSA >2.0 m²: verify protocol BSA cap.'}
                    </div>
                  )}
                  {patient && canEdit && (
                    <button
                      onClick={() => void handleSaveBsaToPatient()}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-700 py-2.5 text-xs font-bold text-white"
                    >
                      <Save className="h-4 w-4" />
                      Save {bsaRes.weightKg} kg & {bsaRes.mosteller.toFixed(2)} m² to {patient.short_name}
                    </button>
                  )}
                </>
              ) : (
                <p className="text-xs text-slate-500">Enter weight (kg) and height (cm) above.</p>
              )}
            </div>
          )}

          {/* FN Antimicrobial Dosing */}
          {tab === 'abx' && (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Regimen (reference only)
                </label>
                <select
                  value={abxId}
                  onChange={(e) => setAbxId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {ANTIMICROBIAL_REGIMENS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.mgPerKgPerDose} mg/kg {r.interval})
                    </option>
                  ))}
                </select>
              </div>
              {patient && patient.allergies && !/^(none|no known|unknown|—|-)$/i.test(patient.allergies.trim()) && (
                <div className="rounded-xl border border-red-400 bg-red-50 px-3 py-2 text-xs font-bold text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
                  ⚠ Patient Allergy: {patient.allergies}
                </div>
              )}
              {abxRes.ok ? (
                <div className="space-y-1.5 rounded-2xl border border-teal-300 bg-teal-50 p-4 dark:border-teal-800 dark:bg-teal-950/50">
                  <div className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                    {abxRes.regimen.indication}
                  </div>
                  <div className="font-mono text-3xl font-extrabold text-teal-950 dark:text-white">
                    {abxRes.doseMg.toLocaleString()} mg{' '}
                    <span className="text-sm font-bold">
                      {abxRes.regimen.route} {abxRes.regimen.interval}
                    </span>
                  </div>
                  {abxRes.capped && (
                    <div className="inline-block rounded bg-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-950">
                      Capped at max {abxRes.regimen.maxMgPerDose} mg/dose (raw {Math.round(abxRes.weightBasedMg)} mg)
                    </div>
                  )}
                  <p className="text-xs text-slate-700 dark:text-slate-300">{abxRes.regimen.note}</p>
                  <p className="text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                    Always verify dose, allergies & renal adjustment against local FN protocol.
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-500">Enter patient weight (kg) above to calculate per-dose reference.</p>
              )}
            </div>
          )}

          {/* PRBC & Urine Output */}
          {tab === 'fluids' && (
            <div className="space-y-4">
              <div className="space-y-2 rounded-2xl border border-slate-200 p-3.5 dark:border-slate-700">
                <div className="text-xs font-bold text-slate-800 dark:text-white">PRBC Transfusion Volume</div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="1"
                    value={prbcDose}
                    onChange={(e) => setPrbcDose(e.target.value)}
                    className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <span className="text-xs text-slate-500">mL/kg (typical 10–15 mL/kg)</span>
                </div>
                {prbcRes.ok && (
                  <div className={`rounded-xl border p-2.5 text-xs ${TONE_BOX[prbcRes.tone]}`}>
                    <strong className="font-mono text-base">{Math.round(prbcRes.totalMl)} mL</strong>{' '}
                    (Range: {Math.round(prbcRes.lowMl)}–{Math.round(prbcRes.highMl)} mL)
                    {prbcRes.outsideTypical && ' · Outside typical 10–15 mL/kg!'}
                  </div>
                )}
              </div>

              <div className="space-y-2 rounded-2xl border border-slate-200 p-3.5 dark:border-slate-700">
                <div className="text-xs font-bold text-slate-800 dark:text-white">Urine Output & Balance</div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-500">Hours</label>
                    <input
                      type="number"
                      value={uoHours}
                      onChange={(e) => setUoHours(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500">Urine (mL)</label>
                    <input
                      type="number"
                      value={uoMl}
                      onChange={(e) => setUoMl(e.target.value)}
                      placeholder="180"
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500">Intake (opt)</label>
                    <input
                      type="number"
                      value={intakeMl}
                      onChange={(e) => setIntakeMl(e.target.value)}
                      placeholder="300"
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>
                {uoRes.ok && (
                  <div className={`rounded-xl border p-2.5 text-xs ${TONE_BOX[uoRes.tone]}`}>
                    <strong className="font-mono text-base">{uoRes.mlPerKgHr.toFixed(2)} mL/kg/h</strong> —{' '}
                    {uoRes.label}
                    {uoRes.balanceMl != null && (
                      <div className="mt-1 font-mono font-semibold">
                        Net balance: {uoRes.balanceMl >= 0 ? '+' : ''}
                        {Math.round(uoRes.balanceMl)} mL
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Corrected Ca & eGFR */}
          {tab === 'labs' && (
            <div className="space-y-4">
              <div className="space-y-2 rounded-2xl border border-slate-200 p-3.5 dark:border-slate-700">
                <div className="text-xs font-bold text-slate-800 dark:text-white">
                  Albumin-Corrected Calcium
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex gap-1">
                    <input
                      inputMode="decimal"
                      value={totalCa}
                      onChange={(e) => setTotalCa(e.target.value)}
                      placeholder="Total Ca"
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <select
                      value={caUnit}
                      onChange={(e) => setCaUnit(e.target.value as CalciumUnit)}
                      className="rounded-lg border border-slate-300 bg-white px-1 text-[10px] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      <option value="mgdl">mg/dL</option>
                      <option value="mmoll">mmol/L</option>
                    </select>
                  </div>
                  <div className="flex gap-1">
                    <input
                      inputMode="decimal"
                      value={albumin}
                      onChange={(e) => setAlbumin(e.target.value)}
                      placeholder="Albumin"
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <select
                      value={albUnit}
                      onChange={(e) => setAlbUnit(e.target.value as AlbuminUnit)}
                      className="rounded-lg border border-slate-300 bg-white px-1 text-[10px] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      <option value="gdl">g/dL</option>
                      <option value="gl">g/L</option>
                    </select>
                  </div>
                </div>
                {caRes.ok && (
                  <div className="rounded-xl border border-teal-200 bg-teal-50 p-2.5 text-xs dark:border-teal-800 dark:bg-teal-950/40">
                    <strong className="font-mono text-base">{caRes.correctedMgDl.toFixed(2)} mg/dL</strong>{' '}
                    ({caRes.correctedMmolL.toFixed(2)} mmol/L) — Ionized Ca preferred if available.
                  </div>
                )}
              </div>

              <div className="space-y-2 rounded-2xl border border-slate-200 p-3.5 dark:border-slate-700">
                <div className="text-xs font-bold text-slate-800 dark:text-white">
                  Pediatric eGFR (Bedside Schwartz)
                </div>
                <div className="flex gap-2">
                  <input
                    inputMode="decimal"
                    value={creat}
                    onChange={(e) => setCreat(e.target.value)}
                    placeholder="Serum Cr"
                    className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <select
                    value={creatUnit}
                    onChange={(e) => setCreatUnit(e.target.value as CreatinineUnit)}
                    className="rounded-lg border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="mgdl">mg/dL</option>
                    <option value="umoll">µmol/L</option>
                  </select>
                </div>
                {egfrRes.ok ? (
                  <div className="rounded-xl border border-sky-200 bg-sky-50 p-2.5 text-xs dark:border-sky-800 dark:bg-sky-950/40">
                    <strong className="font-mono text-base">{Math.round(egfrRes.egfr)} mL/min/1.73 m²</strong>{' '}
                    (Valid ≥1 y, not unstable AKI)
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">Needs Height (cm) above + Serum Creatinine.</p>
                )}
              </div>
            </div>
          )}

          {/* TLS Risk */}
          {tab === 'tls' && (
            <div className="space-y-3">
              <div className="space-y-2">
                {TLS_FEATURES.map((f) => {
                  const checked = tlsSel.includes(f.id);
                  return (
                    <label
                      key={f.id}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-xs font-semibold ${
                        checked
                          ? f.level === 'high'
                            ? 'border-red-400 bg-red-50 text-red-900 dark:bg-red-950/50 dark:text-red-200'
                            : 'border-amber-400 bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
                          : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setTlsSel((prev) =>
                            prev.includes(f.id) ? prev.filter((x) => x !== f.id) : [...prev, f.id]
                          )
                        }
                        className="h-4 w-4 accent-teal-600"
                      />
                      <span className="flex-1">{f.label}</span>
                      <span className="rounded bg-white/80 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-600">
                        {f.level}
                      </span>
                    </label>
                  );
                })}
              </div>
              <div className={`rounded-2xl border p-3.5 text-xs ${TONE_BOX[tlsGuide.tone]}`}>
                {tlsGuide.title && <div className="text-sm font-extrabold">{tlsGuide.title}</div>}
                <p className="mt-1">{tlsGuide.body}</p>
              </div>
            </div>
          )}
        </div>
    </div>
  );
}

export function CalculatorsModal({ patient, latestLab, onClose }: CalculatorsModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 sm:items-center sm:p-4">
      <CalculatorsPanel patient={patient} latestLab={latestLab} onClose={onClose} />
    </div>
  );
}
