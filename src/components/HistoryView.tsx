import { ArrowRightLeft, Clock, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useI18n } from '../i18n/I18nContext';
import { SUB_UNIT_MAP } from '../lib/constants';
import { formatDateTime } from '../lib/dates';

interface HistoryViewProps {
  onOpenPatient: (patientId: string) => void;
}

export function HistoryView({ onOpenPatient }: HistoryViewProps) {
  const { patients, transfers, auditLogs, canEdit, toggleDischarge } = useApp();
  const { t } = useI18n();
  const [tab, setTab] = useState<'discharged' | 'audit' | 'transfers'>('discharged');

  const discharged = patients.filter((p) => p.status === 'discharged');
  const patientMap = new Map(patients.map((p) => [p.id, p]));

  return (
    <div className="space-y-3 pb-24">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('history.title')}</h2>
        <p className="text-xs text-slate-500">{t('history.subtitle')}</p>
      </div>

      <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800">
        {(
          [
            ['discharged', `${t('history.archived')} (${discharged.length})`],
            ['transfers', `${t('history.transfers')} (${transfers.length})`],
            ['audit', t('history.audit')],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              tab === id
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'discharged' && (
        <div className="space-y-2.5">
          {discharged.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
              {t('history.noDischarged')}
            </div>
          ) : (
            discharged.map((pt) => (
              <div
                key={pt.id}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start justify-between gap-2">
                  <button onClick={() => onOpenPatient(pt.id)} className="text-left">
                    <div className="text-sm font-bold text-slate-900 hover:underline dark:text-white">
                      {pt.short_name}{' '}
                      <span className="font-normal text-slate-500">
                        ({pt.age_label} · {pt.mrn})
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400">{pt.diagnosis}</div>
                  </button>
                  {canEdit && (
                    <button
                      onClick={() => void toggleDischarge(pt.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800 dark:border-teal-800 dark:bg-teal-950 dark:text-teal-200"
                    >
                      <RotateCcw className="h-3 w-3" />
                      {t('common.readmit')}
                    </button>
                  )}
                </div>
                {pt.discharge_note && (
                  <p dir="auto" className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {pt.discharge_note}
                  </p>
                )}
                <div className="mt-2 text-[11px] text-slate-500">
                  Last updated by {pt.updated_by_name} · {formatDateTime(pt.updated_at)}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'transfers' && (
        <div className="space-y-2">
          {transfers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
              {t('history.noTransfers')}
            </div>
          ) : (
            transfers.map((tr) => {
              const pt = patientMap.get(tr.patient_id);
              return (
                <div
                  key={tr.id}
                  className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="mt-0.5 rounded-full bg-indigo-50 p-2 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                    <ArrowRightLeft className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                      {pt && (
                        <button
                          onClick={() => onOpenPatient(pt.id)}
                          className="text-teal-700 hover:underline dark:text-teal-400"
                        >
                          {pt.short_name}
                        </button>
                      )}
                      <span className="text-slate-600 dark:text-slate-400">
                        {SUB_UNIT_MAP[tr.from_unit].short} → {SUB_UNIT_MAP[tr.to_unit].short}
                      </span>
                    </div>
                    <p dir="auto" className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">
                      {tr.reason}
                    </p>
                    <div className="mt-1 text-[11px] text-slate-500">
                      {tr.actor_name} · {formatDateTime(tr.created_at)}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div className="space-y-2">
          {auditLogs.slice(0, 80).map((au) => {
            const pt = au.patient_id ? patientMap.get(au.patient_id) : undefined;
            return (
              <div
                key={au.id}
                className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-slate-800 dark:text-slate-200">
                    {pt && (
                      <button
                        onClick={() => onOpenPatient(pt.id)}
                        className="mr-1.5 font-bold text-teal-700 hover:underline dark:text-teal-400"
                      >
                        {pt.short_name}
                      </button>
                    )}
                    {au.summary}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {au.actor_name} · {formatDateTime(au.created_at)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
