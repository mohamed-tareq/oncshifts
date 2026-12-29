-- OncShifts — Pediatric Hem/Onc Handover Schema + RLS + Private Storage
-- Run this once inside your Supabase Dashboard -> SQL Editor.

-- 1. Profiles (maps Supabase Auth users to unit roles & usernames)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  display_name text not null,
  role text not null check (role in ('admin', 'resident', 'viewer')) default 'resident',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. Patients (MRN / short name — DO NOT store Egyptian National IDs)
create table if not exists public.patients (
  id text primary key,
  mrn text not null,
  short_name text not null,
  age_label text not null default '—',
  sex text not null check (sex in ('M', 'F')) default 'M',
  diagnosis text not null,
  sub_unit text not null check (sub_unit in ('ward', 'icu', 'daycare', 'er')) default 'ward',
  phone text not null default '',
  address text not null default '',
  status text not null check (status in ('active', 'discharged')) default 'active',
  severity text not null check (severity in ('unstable', 'watcher', 'stable')) default 'watcher',
  blood_group text not null default 'Pending',
  allergies text not null default 'None known',
  flags jsonb not null default '[]'::jsonb,
  transfusion_thresholds text not null default 'Standard (Hb < 7, Plt < 10)',
  basic_history text not null default '',
  weight_kg numeric,
  bsa numeric,
  discharge_note text,
  version integer not null default 1,
  updated_by text,
  updated_by_name text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_patients_unit_status on public.patients(sub_unit, status);
create index if not exists idx_patients_mrn on public.patients(mrn);

-- 3. Chemo protocols
create table if not exists public.chemo_protocols (
  id text primary key,
  patient_id text not null references public.patients(id) on delete cascade,
  protocol_name text not null,
  cycle_number integer not null default 1,
  cycle_start_date text not null,
  next_due_date text not null default '',
  notes text not null default '',
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

-- 4. 24h On-Call Handovers (I-PASS)
create table if not exists public.handovers (
  id text primary key,
  patient_id text not null references public.patients(id) on delete cascade,
  shift_date text not null,
  shift_label text not null,
  severity text not null check (severity in ('unstable', 'watcher', 'stable')),
  summary text not null default '',
  watch_outs text not null default '',
  copied_from_id text,
  conflict_of_id text,
  conflict_resolved boolean not null default true,
  author_id text,
  author_name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_handovers_patient_created on public.handovers(patient_id, created_at desc);

-- 5. Shift Tasks
create table if not exists public.tasks (
  id text primary key,
  patient_id text not null references public.patients(id) on delete cascade,
  title text not null,
  owner_name text not null,
  priority text not null check (priority in ('urgent', 'normal', 'routine')) default 'normal',
  due_shift_date text not null,
  is_done boolean not null default false,
  carried_over boolean not null default false,
  done_by text,
  done_at timestamptz,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tasks_open on public.tasks(is_done, due_shift_date);

-- 6. Reports (Outside labs, CT/MRI, Echo, Path/Flow, Referrals)
create table if not exists public.reports (
  id text primary key,
  patient_id text not null references public.patients(id) on delete cascade,
  report_type text not null,
  source_type text not null check (source_type in ('in_house', 'outside')) default 'outside',
  center_name text not null,
  report_date text not null,
  title text not null,
  notes text not null default '',
  created_by text not null,
  created_at timestamptz not null default now()
);

-- 7. Lab Entries (Egyptian lab units)
create table if not exists public.lab_entries (
  id text primary key,
  patient_id text not null references public.patients(id) on delete cascade,
  source_type text not null check (source_type in ('in_house', 'outside')) default 'in_house',
  center_name text not null,
  report_date text not null,
  report_id text references public.reports(id) on delete set null,
  wbc numeric,
  anc numeric,
  neut_pct numeric,
  hb numeric,
  plt numeric,
  crp numeric,
  creat numeric,
  alt numeric,
  ast numeric,
  bili numeric,
  k numeric,
  uric numeric,
  po4 numeric,
  ca numeric,
  ldh numeric,
  notes text not null default '',
  created_by text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_labs_patient_date on public.lab_entries(patient_id, report_date desc);

-- 8. Report Photo Metadata (actual compressed JPEGs live in private bucket 'lab-photos')
create table if not exists public.report_photos (
  id text primary key,
  report_id text not null references public.reports(id) on delete cascade,
  patient_id text not null references public.patients(id) on delete cascade,
  storage_path text,
  thumb_path text,
  ocr_status text not null default 'none',
  page_order integer not null default 0,
  size_bytes integer not null default 0,
  mime_type text not null default 'image/jpeg',
  created_at timestamptz not null default now()
);

-- 9. Sub-unit Transfers
create table if not exists public.transfers (
  id text primary key,
  patient_id text not null references public.patients(id) on delete cascade,
  from_unit text not null,
  to_unit text not null,
  reason text not null default '',
  actor_name text not null,
  created_at timestamptz not null default now()
);

-- 10. Audit Log
create table if not exists public.audit_logs (
  id text primary key,
  patient_id text,
  entity_type text not null,
  entity_id text not null,
  action text not null,
  summary text not null,
  actor_id text,
  actor_name text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_patient_created on public.audit_logs(patient_id, created_at desc);

-- ============================================================
-- Security Helper Functions
-- ============================================================
create or replace function public.is_active_member()
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and active = true
  );
$$;

create or replace function public.can_write_clinical()
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and active = true and role in ('admin', 'resident')
  );
$$;

create or replace function public.is_admin_member()
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and active = true and role = 'admin'
  );
$$;

-- ============================================================
-- Enable Row-Level Security (RLS) on every table
-- ============================================================
alter table public.profiles enable row level security;
alter table public.patients enable row level security;
alter table public.chemo_protocols enable row level security;
alter table public.handovers enable row level security;
alter table public.tasks enable row level security;
alter table public.reports enable row level security;
alter table public.lab_entries enable row level security;
alter table public.report_photos enable row level security;
alter table public.transfers enable row level security;
alter table public.audit_logs enable row level security;

-- Profiles: active members can view team directory; only admin can modify profiles
drop policy if exists "profiles_read" on public.profiles;
create policy "profiles_read" on public.profiles for select using (public.is_active_member() or id = auth.uid());
drop policy if exists "profiles_admin_write" on public.profiles;
create policy "profiles_admin_write" on public.profiles for all using (public.is_admin_member());

-- Clinical tables: active members read; admin/resident insert & update; NO hard deletes except tasks
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'patients', 'chemo_protocols', 'handovers', 'reports',
    'lab_entries', 'report_photos', 'transfers', 'audit_logs'
  ] loop
    execute format('drop policy if exists "%s_select" on public.%I', tbl, tbl);
    execute format('create policy "%s_select" on public.%I for select using (public.is_active_member())', tbl, tbl);
    execute format('drop policy if exists "%s_insert" on public.%I', tbl, tbl);
    execute format('create policy "%s_insert" on public.%I for insert with check (public.can_write_clinical())', tbl, tbl);
    execute format('drop policy if exists "%s_update" on public.%I', tbl, tbl);
    execute format('create policy "%s_update" on public.%I for update using (public.can_write_clinical())', tbl, tbl);
  end loop;
end $$;

-- Tasks and Handovers can also be deleted by residents/admins
drop policy if exists "handovers_delete" on public.handovers;
create policy "handovers_delete" on public.handovers for delete using (public.can_write_clinical());

drop policy if exists "tasks_select" on public.tasks;
create policy "tasks_select" on public.tasks for select using (public.is_active_member());
drop policy if exists "tasks_insert" on public.tasks;
create policy "tasks_insert" on public.tasks for insert with check (public.can_write_clinical());
drop policy if exists "tasks_update" on public.tasks;
create policy "tasks_update" on public.tasks for update using (public.can_write_clinical());
drop policy if exists "tasks_delete" on public.tasks;
create policy "tasks_delete" on public.tasks for delete using (public.can_write_clinical());

-- ============================================================
-- Private Storage Bucket for Photographed Outside Labs & Scans
-- ============================================================
insert into storage.buckets (id, name, public)
values ('lab-photos', 'lab-photos', false)
on conflict (id) do update set public = false;

drop policy if exists "lab_photos_read" on storage.objects;
create policy "lab_photos_read" on storage.objects
  for select using (bucket_id = 'lab-photos' and public.is_active_member());

drop policy if exists "lab_photos_write" on storage.objects;
create policy "lab_photos_write" on storage.objects
  for insert with check (bucket_id = 'lab-photos' and public.can_write_clinical());

drop policy if exists "lab_photos_update" on storage.objects;
create policy "lab_photos_update" on storage.objects
  for update using (bucket_id = 'lab-photos' and public.can_write_clinical());
