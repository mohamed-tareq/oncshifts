import { ListChecks, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { SAFETY_CHECKLISTS } from '../data/safetyChecklists';
import { todayISO } from '../lib/dates';
import { En } from './En';

interface ChecklistsModalProps {
  patientId: string;
  patientName: string;
  onClose: () => void;
}

export function ChecklistsModal({ patientId, patientName, onClose }: ChecklistsModalProps) {
  const { addTask, user, notify } = useApp();
  const [selectedId, setSelectedId] = useState(SAFETY_CHECKLISTS[0].id);
  const active = SAFETY_CHECKLISTS.find((c) => c.id === selectedId) || SAFETY_CHECKLISTS[0];
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(active.items.map((it) => [it, true]))
  );
  const [adding, setAdding] = useState(false);

  const selectChecklist = (id: string) => {
    const next = SAFETY_CHECKLISTS.find((c) => c.id === id);
    if (!next) return;
    setSelectedId(id);
    setCheckedItems(Object.fromEntries(next.items.map((it) => [it, true])));
  };

  const chosen = active.items.filter((it) => checkedItems[it]);

  const handleInsert = async () => {
    if (chosen.length === 0) return;
    setAdding(true);
    try {
      const today = todayISO();
      for (const title of chosen) {
        await addTask({
          patient_id: patientId,
          title,
          owner_name: user?.display_name || 'On-Call',
          priority: active.priority,
          due_shift_date: today,
        });
      }
      notify(`Added ${chosen.length} checklist items to ${patientName}`, 'success');
      onClose();
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 sm:items-center sm:p-4">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <ListChecks className="h-5 w-5 text-teal-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Insert Safety Checklist
              </h2>
              <En className="text-[11px] text-slate-500">Adds selected steps to {patientName}’s tasks</En>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
          {SAFETY_CHECKLISTS.map((c) => (
            <button
              key={c.id}
              onClick={() => selectChecklist(c.id)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                c.id === selectedId
                  ? 'bg-teal-700 text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {c.short}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto px-5 py-4" dir="ltr">
          <div className="flex items-center justify-between">
            <div className="text-sm font-bold text-slate-900 dark:text-white">{active.title}</div>
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                active.priority === 'urgent'
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
              }`}
            >
              {active.priority}
            </span>
          </div>

          {active.items.map((item) => (
            <label
              key={item}
              className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <input
                type="checkbox"
                checked={Boolean(checkedItems[item])}
                onChange={() =>
                  setCheckedItems((prev) => ({ ...prev, [item]: !prev[item] }))
                }
                className="mt-0.5 h-4 w-4 accent-teal-600"
              />
              <span>{item}</span>
            </label>
          ))}
        </div>

        <div className="border-t border-slate-200 p-4 dark:border-slate-800">
          <button
            disabled={adding || chosen.length === 0}
            onClick={() => void handleInsert()}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-700 py-3 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Add {chosen.length} Task(s) to Patient
          </button>
        </div>
      </div>
    </div>
  );
}
