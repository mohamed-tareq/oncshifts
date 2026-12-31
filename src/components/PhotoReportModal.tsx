import {
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  RotateCw,
  ScanText,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp, type PendingPhotoDraft } from '../context/AppContext';
import { LAB_FIELDS, REPORT_TYPES } from '../lib/constants';
import { calcANC, formatBytes, todayISO } from '../lib/dates';
import { compressReportPhoto } from '../lib/imageCompress';
import { parseClinicalNumber, validateClinicalValue, type ClinicalFieldKey } from '../lib/numeric';
import { runOfflineLabOcr } from '../lib/ocr';
import type { LabSourceType, LabValues, ReportType } from '../types/clinical';

interface PhotoReportModalProps {
  patientId: string;
  patientName: string;
  onClose: () => void;
}

interface DraftWithPreview extends PendingPhotoDraft {
  id: string;
  previewUrl: string;
  originalBytes: number;
}

export function PhotoReportModal({ patientId, patientName, onClose }: PhotoReportModalProps) {
  const { settings, updateSettings, addLabAndOrReport, notify } = useApp();

  const [sourceType, setSourceType] = useState<LabSourceType>('outside');
  const [centerName, setCenterName] = useState(settings.recent_centers[0] || 'Al-Mokhtabar');
  const [reportType, setReportType] = useState<ReportType>('lab');
  const [reportDate, setReportDate] = useState(todayISO());
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');

  const [drafts, setDrafts] = useState<DraftWithPreview[]>([]);
  const [compressing, setCompressing] = useState(false);

  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrProgress, setOcrProgress] = useState<{ pct: number; label: string } | null>(null);
  const [ocrNotice, setOcrNotice] = useState<{
    tone: 'ok' | 'warn';
    message: string;
  } | null>(null);

  const [showLabGrid, setShowLabGrid] = useState(true);
  const [labInputs, setLabInputs] = useState<Record<string, string>>({});
  const [previewRot, setPreviewRot] = useState(0);
  const [saving, setSaving] = useState(false);

  const camInputRef = useRef<HTMLInputElement>(null);
  const galInputRef = useRef<HTMLInputElement>(null);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      drafts.forEach((d) => URL.revokeObjectURL(d.previewUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setCompressing(true);
    try {
      const added: DraftWithPreview[] = [];
      for (const file of Array.from(fileList)) {
        const res = await compressReportPhoto(file);
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          blob: res.blob,
          thumbBlob: res.thumbBlob,
          mimeType: res.mimeType,
          sizeBytes: res.sizeBytes,
          originalBytes: res.originalBytes,
          previewUrl: URL.createObjectURL(res.blob),
          ocrStatus: 'none',
        });
      }
      setDrafts((prev) => [...prev, ...added]);
      const savedTotal = added.reduce((a, b) => a + b.originalBytes, 0);
      const nextTotal = added.reduce((a, b) => a + b.sizeBytes, 0);
      notify(
        `Compressed ${added.length} photo(s): ${formatBytes(savedTotal)} → ${formatBytes(nextTotal)}`,
        'success'
      );
    } catch {
      notify('Could not process one of the images.', 'error');
    } finally {
      setCompressing(false);
    }
  };

  const removeDraft = (id: string) => {
    setDrafts((prev) => {
      const target = prev.find((d) => d.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((d) => d.id !== id);
    });
  };

  const handleRunOcr = async () => {
    const first = drafts[0];
    if (!first) return;
    setOcrRunning(true);
    setOcrNotice(null);
    setOcrProgress({ pct: 5, label: 'Starting offline OCR…' });

    try {
      const res = await runOfflineLabOcr(first.blob, (pct, label) =>
        setOcrProgress({ pct, label })
      );

      if (res.matchedCount > 0) {
        setShowLabGrid(true);
        setLabInputs((prev) => {
          const next = { ...prev };
          for (const [k, v] of Object.entries(res.extracted)) {
            if (v != null) next[k] = String(v);
          }
          return next;
        });
        setDrafts((prev) =>
          prev.map((d, i) =>
            i === 0 ? { ...d, ocrStatus: res.status, ocrText: res.rawText } : d
          )
        );
        await updateSettings({ ocr_pack_cached: true });
        setOcrNotice({
          tone: 'ok',
          message: `Pre-filled ${res.matchedCount} value(s) from the photo. Please double-check every number before saving!`,
        });
      } else {
        setDrafts((prev) =>
          prev.map((d, i) => (i === 0 ? { ...d, ocrStatus: 'failed' } : d))
        );
        setOcrNotice({
          tone: 'warn',
          message:
            res.error ||
            'Could not read printed numbers clearly (handwritten/blurry/skewed paper). No problem — your compressed photo is safely attached! Type key numbers below or save photo as-is.',
        });
      }
    } finally {
      setOcrRunning(false);
    }
  };

  const labFieldValidation = useMemo(() => {
    const values: LabValues = {};
    const errors: Record<string, string> = {};
    const extremes: Record<string, string> = {};
    for (const f of LAB_FIELDS) {
      const raw = labInputs[f.key];
      if (!raw || raw.trim() === '') continue;
      const parsed = parseClinicalNumber(raw);
      if (!parsed.ok) {
        errors[f.key] = parsed.message;
        continue;
      }
      if (parsed.value == null) continue;
      const fieldKey = (f.key === 'wbc' ? 'wbc_k' : f.key) as ClinicalFieldKey;
      const check = validateClinicalValue(fieldKey, parsed.value);
      if (check.level === 'block') {
        errors[f.key] = check.message || 'Out of possible range.';
        continue;
      }
      if (check.level === 'extreme') {
        extremes[f.key] = check.message || 'Extreme value — confirm.';
      }
      values[f.key] = parsed.value;
    }
    return { values, errors, extremes };
  }, [labInputs]);

  const parsedLabValues = labFieldValidation.values;
  const labErrors = labFieldValidation.errors;
  const labExtremes = labFieldValidation.extremes;
  const hasLabErrors = Object.keys(labErrors).length > 0;
  const hasLabExtremes = Object.keys(labExtremes).length > 0;

  const autoAnc = useMemo(
    () => (parsedLabValues.anc == null ? calcANC(parsedLabValues.wbc, parsedLabValues.neut_pct) : null),
    [parsedLabValues.anc, parsedLabValues.neut_pct, parsedLabValues.wbc]
  );

  const hasAnyLab = Object.keys(parsedLabValues).length > 0;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hasLabErrors) {
      notify('Fix invalid or impossible lab values before saving.', 'error');
      return;
    }
    if (hasLabExtremes) {
      const summary = Object.values(labExtremes).join('\n');
      if (!window.confirm(`${summary}\n\nSave these extreme value(s)?`)) return;
    }
    if (drafts.length === 0 && !hasAnyLab && !title.trim() && !notes.trim()) {
      notify('Attach a photo or enter at least one lab value.', 'warning');
      return;
    }
    setSaving(true);
    try {
      await addLabAndOrReport({
        patient_id: patientId,
        source_type: sourceType,
        center_name: sourceType === 'in_house' ? 'In-house Lab' : centerName,
        report_date: reportDate,
        report_type: reportType,
        title: title.trim() || `${REPORT_TYPES.find((r) => r.id === reportType)?.label || 'Report'}`,
        notes,
        labValues: hasAnyLab ? parsedLabValues : undefined,
        photos: drafts,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 sm:items-center sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Add Lab / Outside Report
            </h2>
            <p className="text-xs text-slate-500">{patientName} · Egyptian lab units</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Source Toggle */}
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setSourceType('outside')}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                sourceType === 'outside'
                  ? 'bg-white text-sky-900 shadow-sm dark:bg-slate-900 dark:text-sky-300'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Outside Center (Photo/Paper)
            </button>
            <button
              type="button"
              onClick={() => {
                setSourceType('in_house');
                setCenterName('In-house Lab');
              }}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                sourceType === 'in_house'
                  ? 'bg-white text-teal-900 shadow-sm dark:bg-slate-900 dark:text-teal-300'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              In-House Hospital Lab
            </button>
          </div>

          {/* Date, Type, Center */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Report Type
              </label>
              <select
                value={reportType}
                onChange={(e) => {
                  const next = e.target.value as ReportType;
                  setReportType(next);
                  setShowLabGrid(next === 'lab');
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {REPORT_TYPES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Report Date
              </label>
              <input
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          {sourceType === 'outside' && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Center / Lab Name
              </label>
              <input
                value={centerName}
                onChange={(e) => setCenterName(e.target.value)}
                placeholder="e.g. Al-Mokhtabar, Al-Borg, Alfa Scan"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto py-0.5">
                {settings.recent_centers.slice(0, 6).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCenterName(c)}
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                      centerName === c
                        ? 'border-sky-500 bg-sky-50 text-sky-900 dark:bg-sky-950 dark:text-sky-200'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-400'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Photographed Paper Attachment */}
          <div className="space-y-2.5 rounded-2xl border border-dashed border-sky-300 bg-sky-50/40 p-3.5 dark:border-sky-800 dark:bg-sky-950/20">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Photographed Papers / Scans
                </div>
                <div className="text-[11px] text-slate-500">
                  Auto-compressed (~150–250 KB/page) for weak signal & free storage.
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                ref={camInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  void handleFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <input
                ref={galInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  void handleFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={compressing}
                onClick={() => camInputRef.current?.click()}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-sky-700 px-3 py-2.5 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
              >
                <Camera className="h-4 w-4" />
                Snap Photo
              </button>
              <button
                type="button"
                disabled={compressing}
                onClick={() => galInputRef.current?.click()}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-sky-300 bg-white px-3 py-2.5 text-xs font-semibold text-sky-900 hover:bg-sky-50 disabled:opacity-60 dark:border-sky-700 dark:bg-slate-900 dark:text-sky-200"
              >
                <ImagePlus className="h-4 w-4" />
                Gallery (Multi)
              </button>
            </div>

            {compressing && (
              <div className="flex items-center gap-2 text-xs font-medium text-sky-800 dark:text-sky-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Compressing photo for fast offline save…
              </div>
            )}

            {/* Attached Draft Thumbnails */}
            {drafts.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {drafts.map((d, idx) => (
                    <div
                      key={d.id}
                      className="relative shrink-0 overflow-hidden rounded-xl border border-slate-300 bg-white dark:border-slate-700"
                    >
                      <img
                        src={d.previewUrl}
                        alt={`Page ${idx + 1}`}
                        style={idx === 0 ? { transform: `rotate(${previewRot}deg)` } : undefined}
                        className="h-24 w-20 object-cover"
                      />
                      <span className="absolute bottom-0 inset-x-0 bg-black/65 px-1 py-0.5 text-center text-[9px] font-semibold text-white">
                        P{idx + 1} · {formatBytes(d.sizeBytes)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeDraft(d.id)}
                        className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Inline readable preview for typing numbers side-by-side */}
                {reportType === 'lab' && drafts[0] && (
                  <div className="overflow-hidden rounded-xl border border-slate-300 bg-slate-900">
                    <div className="flex items-center justify-between px-2.5 py-1 text-[10px] text-slate-300">
                      <span>Reference photo (pinch/scroll to read while typing below)</span>
                      <button
                        type="button"
                        onClick={() => setPreviewRot((r) => (r + 90) % 360)}
                        className="inline-flex items-center gap-1 rounded bg-white/10 px-1.5 py-0.5 hover:bg-white/20"
                      >
                        <RotateCw className="h-3 w-3" /> Rotate
                      </button>
                    </div>
                    <div className="max-h-48 overflow-auto bg-black p-1 text-center">
                      <img
                        src={drafts[0].previewUrl}
                        alt="Lab reference"
                        style={{ transform: `rotate(${previewRot}deg)` }}
                        className="mx-auto max-h-44 rounded"
                      />
                    </div>
                  </div>
                )}

                {/* Optional Offline OCR Trigger */}
                {reportType === 'lab' && (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      disabled={ocrRunning}
                      onClick={() => void handleRunOcr()}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-teal-300 bg-teal-50 py-2 text-xs font-bold text-teal-900 transition hover:bg-teal-100 disabled:opacity-60 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200"
                    >
                      {ocrRunning ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ScanText className="h-4 w-4" />
                      )}
                      {ocrRunning
                        ? ocrProgress?.label || 'Scanning…'
                        : 'Try Scan Numbers (Optional Offline OCR)'}
                    </button>
                    {ocrRunning && ocrProgress && (
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-teal-100">
                        <div
                          className="h-full bg-teal-600 transition-all"
                          style={{ width: `${ocrProgress.pct}%` }}
                        />
                      </div>
                    )}
                    {ocrNotice && (
                      <div
                        className={`flex items-start gap-2 rounded-xl px-3 py-2 text-[11px] font-medium ${
                          ocrNotice.tone === 'ok'
                            ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200'
                            : 'bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
                        }`}
                      >
                        {ocrNotice.tone === 'ok' && <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                        <span>{ocrNotice.message}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Quick Lab Values (Egyptian units) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowLabGrid((v) => !v)}
                className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200"
              >
                {showLabGrid ? '▾' : '▸'} Lab Values (Optional — Egyptian Units)
              </button>
              {autoAnc != null && (
                <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-bold text-teal-900">
                  Auto ANC: {autoAnc} cells/µL
                </span>
              )}
            </div>

            {showLabGrid && (
              <div className="grid grid-cols-3 gap-2">
                {LAB_FIELDS.map((f) => {
                  const err = labErrors[f.key];
                  const ext = labExtremes[f.key];
                  return (
                    <div key={f.key}>
                      <label className="mb-0.5 flex items-baseline justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        <span>{f.short}</span>
                        <span className="text-[9px] font-normal opacity-80">{f.unit}</span>
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        dir="ltr"
                        value={labInputs[f.key] ?? ''}
                        onChange={(e) =>
                          setLabInputs((prev) => ({ ...prev, [f.key]: e.target.value }))
                        }
                        placeholder={f.placeholder}
                        className={`w-full rounded-lg border bg-white px-2.5 py-1.5 font-mono text-sm focus:outline-none dark:bg-slate-800 dark:text-white ${
                          err
                            ? 'border-red-500 ring-1 ring-red-400'
                            : ext
                              ? 'border-amber-500 ring-1 ring-amber-400'
                              : 'border-slate-300 focus:border-teal-600 dark:border-slate-700'
                        }`}
                      />
                      {err && <p className="mt-0.5 text-[10px] font-semibold text-red-600">{err}</p>}
                      {!err && ext && <p className="mt-0.5 text-[10px] font-semibold text-amber-700">Check value</p>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Title & Notes */}
          <div className="space-y-2">
            <input
              dir="auto"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Short title (e.g. CT Chest, CBC pre-chemo, Echo)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <textarea
              dir="auto"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Impression / summary notes (English or Arabic OK)…"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={saving || compressing}
            className="w-full rounded-xl bg-teal-700 py-3 text-sm font-bold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60"
          >
            {saving
              ? 'Saving offline…'
              : drafts.length > 0
                ? `Save Report (${drafts.length} Photo${drafts.length > 1 ? 's' : ''})`
                : 'Save Lab Entry'}
          </button>
        </form>
      </div>
    </div>
  );
}
