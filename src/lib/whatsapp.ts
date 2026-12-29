import { APP_NAME, SEVERITY_META, SUB_UNIT_MAP, URGENT_FLAG_MAP } from './constants';
import { calcCycleDay, formatShiftLabel, getInitials, todayISO } from './dates';
import type { ChemoProtocol, Handover, LabEntry, Patient, TaskItem } from '../types/clinical';

function displayName(patient: Patient, initialsOnly: boolean): string {
  return initialsOnly ? getInitials(patient.short_name) : patient.short_name;
}

function formatKeyLabsLine(lab?: LabEntry): string | null {
  if (!lab) return null;
  const parts: string[] = [];
  if (lab.wbc != null) parts.push(`WBC ${lab.wbc}`);
  if (lab.anc != null) parts.push(`ANC ${lab.anc}`);
  if (lab.hb != null) parts.push(`Hb ${lab.hb}`);
  if (lab.plt != null) parts.push(`Plt ${lab.plt}`);
  if (lab.crp != null) parts.push(`CRP ${lab.crp}`);
  if (lab.creat != null) parts.push(`Cr ${lab.creat}`);
  if (lab.k != null) parts.push(`K ${lab.k}`);
  if (lab.uric != null) parts.push(`UA ${lab.uric}`);
  if (parts.length === 0) return null;
  const src = lab.source_type === 'outside' ? ` (${lab.center_name || 'Outside'})` : '';
  return `Labs [${lab.report_date}]${src}: ${parts.join(' | ')}`;
}

export function formatPatientWhatsApp(params: {
  patient: Patient;
  protocol?: ChemoProtocol;
  handover?: Handover;
  latestLab?: LabEntry;
  openTasks: TaskItem[];
  initialsOnly: boolean;
}): string {
  const { patient, protocol, handover, latestLab, openTasks, initialsOnly } = params;
  const sev = SEVERITY_META[patient.severity];
  const unit = SUB_UNIT_MAP[patient.sub_unit];
  const flags = patient.flags.map((f) => URGENT_FLAG_MAP[f]?.short || f).join(', ');

  const lines: string[] = [];
  lines.push(
    `${sev.emoji} *${displayName(patient, initialsOnly)}* (${patient.age_label}${patient.sex}) · ${unit.short}`
  );
  const locLine = patient.address ? ` | ${patient.address}` : '';
  lines.push(`MRN: ${patient.mrn} | ${patient.diagnosis} | BG: ${patient.blood_group || '—'}${locLine}`);
  if (!initialsOnly && patient.phone) lines.push(`Phone: ${patient.phone}`);

  if (flags) lines.push(`Flags: ${flags}`);
  if (protocol) {
    lines.push(
      `Chemo: ${protocol.protocol_name} · C${protocol.cycle_number}D${calcCycleDay(protocol.cycle_start_date)}`
    );
  }
  const labLine = formatKeyLabsLine(latestLab);
  if (labLine) lines.push(labLine);
  if (handover?.summary) lines.push(`Summary: ${handover.summary.trim()}`);
  if (handover?.watch_outs) lines.push(`Watch-out: ${handover.watch_outs.trim()}`);
  if (openTasks.length > 0) {
    lines.push('Pending:');
    openTasks.forEach((t) => {
      const pTag = t.priority === 'urgent' ? ' [URGENT]' : '';
      lines.push(`  • ${t.title}${pTag}`);
    });
  }
  return lines.join('\n');
}

export function formatUnitWhatsApp(params: {
  unitLabel: string;
  items: Array<{
    patient: Patient;
    protocol?: ChemoProtocol;
    handover?: Handover;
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
  const header = [
    `*${APP_NAME} — ${unitLabel} Handover*`,
    `${formatShiftLabel(shiftDate || todayISO())} | ${sorted.length} active patient(s)`,
    '────────────────',
  ].join('\n');

  if (sorted.length === 0) return `${header}\nNo active patients.`;

  const body = sorted.map((it) => formatPatientWhatsApp({ ...it, initialsOnly })).join('\n\n');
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
