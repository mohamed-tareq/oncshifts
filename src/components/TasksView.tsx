import { CheckCircle2, Circle, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useI18n } from '../i18n/I18nContext';
import { SUB_UNIT_MAP } from '../lib/constants';
import { formatShortDate, todayISO } from '../lib/dates';
import type { TaskPriority } from '../types/clinical';

interface TasksViewProps {
  onOpenPatient: (patientId: string) => void;
}

export function TasksView({ onOpenPatient }: TasksViewProps) {
  const { patients, tasks, user, canEdit, addTask, toggleTask, deleteTask } = useApp();
  const { t } = useI18n();
  const [filter, setFilter] = useState<'open' | 'urgent' | 'mine' | 'done'>('open');
  const [adding, setAdding] = useState(false);
  const [patientId, setPatientId] = useState('');
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('normal');
  const [owner, setOwner] = useState(user?.display_name || '');

  const activePatients = useMemo(() => patients.filter((p) => p.status === 'active'), [patients]);
  const patientMap = useMemo(() => new Map(patients.map((p) => [p.id, p])), [patients]);

  const filtered = useMemo(() => {
    const rank = { urgent: 0, normal: 1, routine: 2 };
    return tasks
      .filter((t) => {
        if (filter === 'open') return !t.is_done;
        if (filter === 'urgent') return !t.is_done && t.priority === 'urgent';
        if (filter === 'mine')
          return (
            !t.is_done &&
            user &&
            t.owner_name.toLowerCase().includes(user.display_name.toLowerCase().split(' ')[1] || user.display_name.toLowerCase())
          );
        return t.is_done;
      })
      .sort((a, b) => rank[a.priority] - rank[b.priority] || a.due_shift_date.localeCompare(b.due_shift_date));
  }, [filter, tasks, user]);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetPt = patientId || activePatients[0]?.id;
    if (!targetPt || !title.trim()) return;
    await addTask({
      patient_id: targetPt,
      title,
      owner_name: owner || user?.display_name || 'On-Call',
      priority,
      due_shift_date: todayISO(),
    });
    setTitle('');
    setAdding(false);
  };

  return (
    <div className="space-y-3 pb-24">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('tasks.title')}</h2>
          <p className="text-xs text-slate-500">{t('tasks.subtitle')}</p>
        </div>
        {canEdit && (
          <button
            onClick={() => setAdding(!adding)}
            className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            {t('tasks.addTask')}
          </button>
        )}
      </div>

      {adding && activePatients.length > 0 && (
        <form
          onSubmit={handleQuickAdd}
          className="space-y-2.5 rounded-2xl border border-teal-200 bg-white p-3.5 shadow-sm dark:border-teal-900 dark:bg-slate-900"
        >
          <select
            value={patientId || activePatients[0]?.id}
            onChange={(e) => setPatientId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {activePatients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.short_name} ({SUB_UNIT_MAP[p.sub_unit].short} · {p.mrn})
              </option>
            ))}
          </select>
          <input
            dir="auto"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Chase CBC / blood culture / sign chemo consent"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <div className="flex gap-2">
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="urgent">Urgent</option>
              <option value="normal">Normal</option>
              <option value="routine">Routine</option>
            </select>
            <input
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
              placeholder="Owner"
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="submit"
              className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white"
            >
              Save
            </button>
          </div>
        </form>
      )}

      {/* Filter Pills */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto">
        {(
          [
            ['open', `${t('tasks.open')} (${tasks.filter((x) => !x.is_done).length})`],
            ['urgent', `${t('tasks.urgent')} (${tasks.filter((x) => !x.is_done && x.priority === 'urgent').length})`],
            ['mine', t('tasks.mine')],
            ['done', `${t('tasks.done')} (${tasks.filter((x) => x.is_done).length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setFilter(id)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              filter === id
                ? 'bg-slate-900 text-white dark:bg-teal-600'
                : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
          {t('tasks.empty')}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((t) => {
            const pt = patientMap.get(t.patient_id);
            return (
              <div
                key={t.id}
                className={`flex items-start gap-3 rounded-2xl border bg-white p-3.5 shadow-sm dark:bg-slate-900 ${
                  t.is_done
                    ? 'border-slate-200 opacity-70 dark:border-slate-800'
                    : t.priority === 'urgent'
                      ? 'border-rose-300 dark:border-rose-900'
                      : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <button
                  disabled={!canEdit}
                  onClick={() => void toggleTask(t.id)}
                  className="mt-0.5 shrink-0 text-teal-700 disabled:opacity-50 dark:text-teal-400"
                  aria-label="Toggle task done"
                >
                  {t.is_done ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  ) : (
                    <Circle className="h-5 w-5" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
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
                    {pt && (
                      <button
                        onClick={() => onOpenPatient(pt.id)}
                        className="text-xs font-bold text-teal-700 hover:underline dark:text-teal-400"
                      >
                        {pt.short_name} · {SUB_UNIT_MAP[pt.sub_unit].short}
                        {pt.address ? ` (${pt.address})` : ''}
                      </button>
                    )}
                  </div>
                  <p
                    dir="auto"
                    className={`mt-1 text-sm font-medium ${
                      t.is_done
                        ? 'text-slate-500 line-through'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {t.title}
                  </p>
                  <div className="mt-1 text-[11px] text-slate-500">
                    Owner: {t.owner_name} · Shift {formatShortDate(t.due_shift_date)}
                    {t.is_done && t.done_by ? ` · Done by ${t.done_by}` : ''}
                  </div>
                </div>
                {canEdit && (
                  <button
                    onClick={() => void deleteTask(t.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-slate-800"
                    aria-label="Delete task"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
