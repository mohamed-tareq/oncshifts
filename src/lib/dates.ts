import { SHIFT_TYPE_LABEL } from './constants';

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function offsetDateISO(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatShiftLabel(dateISO: string): string {
  return `${SHIFT_TYPE_LABEL} · ${formatShortDate(dateISO)}`;
}

export function formatShortDate(dateISO: string): string {
  if (!dateISO) return '';
  const parts = dateISO.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateISO;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

export function formatTimeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'yesterday';
  return `${days}d ago`;
}

export function formatClock(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return `${date}, ${time}`;
}

/**
 * Calculates Cycle Day (1-indexed: start date is Day 1).
 * Uses UTC calendar dates so DST transitions (e.g. Egypt summer-time 23h/25h days)
 * never shift the day count off by 1.
 */
export function calcCycleDay(startDateISO: string, todayOverrideISO?: string): number {
  if (!startDateISO) return 1;
  const [sy, sm, sd] = startDateISO.split('-').map(Number);
  if ([sy, sm, sd].some((n) => !Number.isFinite(n))) return 1;

  let ty: number;
  let tm: number;
  let td: number;
  if (todayOverrideISO) {
    [ty, tm, td] = todayOverrideISO.split('-').map(Number);
  } else {
    const now = new Date();
    ty = now.getFullYear();
    tm = now.getMonth() + 1;
    td = now.getDate();
  }

  const startUtc = Date.UTC(sy, sm - 1, sd);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const diffDays = Math.round((todayUtc - startUtc) / 86_400_000);
  return Math.max(1, diffDays + 1);
}

/**
 * Egyptian lab unit ANC calculation:
 * WBC is in ×10³/µL, Neut% is percentage (0–100) -> ANC in cells/µL.
 */
export function calcANC(wbc: number | null | undefined, neutPct: number | null | undefined): number | null {
  if (wbc == null || neutPct == null || Number.isNaN(wbc) || Number.isNaN(neutPct)) return null;
  if (wbc < 0 || neutPct < 0 || neutPct > 100) return null;
  return Math.round(wbc * 1000 * (neutPct / 100));
}

export function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'id-' + Math.random().toString(36).slice(2) + '-' + Date.now().toString(36);
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('.') + '.';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
