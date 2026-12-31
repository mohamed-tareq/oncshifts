import { APP_NAME, LAB_FIELDS, SEVERITY_META } from './constants';
import { formatShortDate, formatShiftLabel, getInitials, todayISO } from './dates';
import type { ChemoProtocol, Handover, LabEntry, Patient, TaskItem } from '../types/clinical';

function hasRealAllergy(allergies: string | null | undefined): boolean {
  if (!allergies) return false;
  const clean = allergies.trim().toLowerCase();
  return Boolean(clean) && !['none', 'none known', 'nka', 'nkda', 'unknown', '—', '-'].includes(clean);
}

function displayLabel(patient: Patient, initialsOnly: boolean, includeAge: boolean): string {
  const base = initialsOnly ? getInitials(patient.short_name) : patient.short_name.trim();
  if (includeAge && patient.age_label && patient.age_label !== '—') {
    return `${base} (${patient.age_label})`;
  }
  return base;
}

function formatLatestLabsShort(lab: LabEntry | undefined, refDateISO: string): string | null {
  if (!lab) return null;
  const parts: string[] = [];
  for (const key of ['wbc', 'anc', 'hb', 'plt', 'crp', 'creat', 'k', 'uric', 'ldh'] as const) {
    const val = lab[key];
    if (val == null) continue;
    const def = LAB_FIELDS.find((f) => f.key === key);
    parts.push(`${def?.short || key} ${val}`);
  }
  if (parts.length === 0) return null;
  const dateSuffix = lab.report_date && lab.report_date !== refDateISO ? ` (${formatShortDate(lab.report_date)})` : '';
  return `${parts.join(' · ')}${dateSuffix}`;
}

export function formatPatientWhatsApp(params: {
  patient: Patient;
  protocol?: ChemoProtocol;
  handover?: Handover;
  previousHandover?: Handover;
  latestLab?: LabEntry;
  openTasks: TaskItem[];
  initialsOnly: boolean;
  includeAge?: boolean;
}): string {
  const {
    patient,
    handover,
    previousHandover,
    latestLab,
    openTasks,
    initialsOnly,
    includeAge = false,
  } = params;

  const lines: string[] = [];
  lines.push(`*${displayLabel(patient, initialsOnly, includeAge)}*`);

  if (hasRealAllergy(patient.allergies)) {
    lines.push(`⚠ Allergy: ${patient.allergies.trim()}`);
  }

  if (previousHandover?.summary?.trim()) {
    lines.push('');
    lines.push(`Previous (${formatShortDate(previousHandover.shift_date)}):`);
    lines.push(previousHandover.summary.trim());
  }

  const refDate = handover?.shift_date || todayISO();
  const newLines: string[] = [];
  if (handover?.summary?.trim()) newLines.push(handover.summary.trim());

  const labLine = formatLatestLabsShort(latestLab, refDate);
  if (labLine) newLines.push(labLine);

  if (handover?.watch_outs?.trim()) {
    newLines.push(`Watch: ${handover.watch_outs.trim()}`);
  }

  if (openTasks.length > 0) {
    const taskList = openTasks
      .map((t) => (t.priority === 'urgent' ? `${t.title} [URGENT]` : t.title))
      .join(', ');
    newLines.push(`Pending: ${taskList}`);
  }

  if (newLines.length > 0) {
    lines.push('');
    lines.push(`New (${formatShortDate(refDate)}):`);
    lines.push(...newLines);
  }

  return lines.join('\n');
}

export function formatUnitWhatsApp(params: {
  unitLabel: string;
  items: Array<{
    patient: Patient;
    protocol?: ChemoProtocol;
    handover?: Handover;
    previousHandover?: Handover;
    latestLab?: LabEntry;
    openTasks: TaskItem[];
  }>;
  initialsOnly: boolean;
  shiftDate?: string;
}): string {
  const { unitLabel, items, initialsOnly, shiftDate } = params;
  const sorted = [...items].sort(
    (a, b) => SEVERITY_META[a.patient.severity].rank - SEVERITY_META[b.patient.severity].rank
  );

  // Detect name/initials collisions -> include age only for colliding entries
  const labelCounts = new Map<string, number>();
  for (const it of sorted) {
    const key = displayLabel(it.patient, initialsOnly, false).toLowerCase();
    labelCounts.set(key, (labelCounts.get(key) || 0) + 1);
  }

  const header = [
    `*${APP_NAME} — ${unitLabel}*`,
    `${formatShiftLabel(shiftDate || todayISO())} · ${sorted.length} patient(s)`,
    '────────────────',
  ].join('\n');

  if (sorted.length === 0) return `${header}\nNo active patients.`;

  const body = sorted
    .map((it) => {
      const key = displayLabel(it.patient, initialsOnly, false).toLowerCase();
      const collides = (labelCounts.get(key) || 0) > 1;
      return formatPatientWhatsApp({ ...it, initialsOnly, includeAge: collides });
    })
    .join('\n\n');

  return `${header}\n\n${body}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
