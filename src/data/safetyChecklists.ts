import type { TaskPriority } from '../types/clinical';

export interface SafetyChecklist {
  id: string;
  title: string;
  short: string;
  priority: TaskPriority;
  items: string[];
}

/**
 * Shift-critical safety checklists adapted from PedsOnc Pocket (MIT).
 * Inserted as patient tasks with 1 tap so nothing gets dropped on call.
 */
export const SAFETY_CHECKLISTS: SafetyChecklist[] = [
  {
    id: 'fn-rapid',
    title: 'Febrile Neutropenia Rapid Actions',
    short: 'FN <60 min',
    priority: 'urgent',
    items: [
      'Time-stamp fever (Tmax ≥38.3°C once or ≥38.0°C ×1h)',
      'Assess ABCs & shock signs',
      'Draw blood cultures from ALL CVC/Port lumens + peripheral',
      'Give 1st dose broad-spectrum IV antibiotic within 60 MINUTES',
      'Order CBC w/ diff, CRP, CMP; targeted imaging only if symptomatic',
      'Decide if vancomycin needed (instability, CVC infection, mucositis)',
      'Reassess vitals frequently over next 2–4 hours',
    ],
  },
  {
    id: 'transfusion-check',
    title: 'Pre-Transfusion Safety Check',
    short: 'Transfusion',
    priority: 'urgent',
    items: [
      'Confirm patient identity & active type/crossmatch',
      'Verify special orders: LEUKOREDUCED + IRRADIATED',
      'Confirm WBC <100k (avoid routine PRBCs in hyperleukocytosis!)',
      'Verify volume (10–15 mL/kg PRBC) & infusion rate',
      'Record baseline vitals, then q15 min initially',
      'Stop immediately if fever/chills/hives/wheeze & call senior',
    ],
  },
  {
    id: 'it-chemo',
    title: 'Intrathecal Chemo Safety Check',
    short: 'IT Chemo',
    priority: 'urgent',
    items: [
      'Confirm indication, protocol, consent & hold criteria (ANC/Plt/fever)',
      'Verify drug is preservative-free MTX / Cytarabine / Hydrocortisone ONLY',
      'Independent double-check: route, dose (age-based MTX cap) & volume',
      'Label syringe "FOR INTRATHECAL USE ONLY" — separate from IV tray',
      'Remove equivalent CSF volume before slow injection; confirm free flow',
      'Document opening pressure, CSF sent, drug/dose & post-IT neuro check',
    ],
  },
  {
    id: 'chemo-safety',
    title: 'Chemo Double-Check',
    short: 'Chemo Check',
    priority: 'normal',
    items: [
      'Confirm protocol, cycle, day & eligibility labs (ANC/Plt/LFTs/eGFR)',
      'Recalculate BSA from current weight/height & check BSA caps',
      'Verify pre-meds (antiemetics, hydration, mesna, leucovorin timing)',
      'Verify organ baselines (Echo for anthracyclines, renal for platinum)',
      'Two-person independent check: drug, dose, rate, route & line',
      'Vesicant? Confirm blood return + keep extravasation kit at bedside',
    ],
  },
  {
    id: 'fn-review',
    title: 'Post-FN 48–72h Review & Discharge',
    short: 'FN Review',
    priority: 'normal',
    items: [
      'Still febrile at 48–72h? Reassess source, repeat cultures, consider imaging',
      'Review all culture results & antimicrobial day-counts / drug levels',
      'Check discharge criteria: afebrile ≥24h, counts recovering, clinically well',
      'Confirm reliable caregiver, working thermometer & written return signs',
      'Confirm next labs & Day Care follow-up appointment',
    ],
  },
  {
    id: 'admission',
    title: 'New Oncology Admission',
    short: 'Admission',
    priority: 'normal',
    items: [
      'Confirm diagnosis, protocol phase, cycle & last chemo nadir date',
      'Verify weight (kg), height (cm) & BSA (m²)',
      'Check CVC type & blood return + allergies + G6PD status',
      'Send CBC/ANC, CMP, Mg, PO4, Uric acid, LDH, Coags',
      'Confirm irradiated/leukoreduced blood product flag & parent phone',
    ],
  },
];
