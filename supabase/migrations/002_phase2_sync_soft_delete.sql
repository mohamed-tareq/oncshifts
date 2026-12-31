-- OncShifts Phase 2 Migration: Soft Deletes & Base Version Tracking
-- Run this ONCE in Supabase Dashboard -> SQL Editor AFTER 001_init.sql.
-- Deploying the frontend to GitHub Pages does NOT run SQL migrations automatically.

alter table public.patients
  add column if not exists deleted_at timestamptz;

alter table public.handovers
  add column if not exists base_updated_at timestamptz,
  add column if not exists deleted_at timestamptz;

alter table public.tasks
  add column if not exists deleted_at timestamptz;

alter table public.lab_entries
  add column if not exists deleted_at timestamptz;

alter table public.reports
  add column if not exists deleted_at timestamptz;

alter table public.report_photos
  add column if not exists deleted_at timestamptz;

-- Optional index for faster sync pulls excluding deleted tombstones
create index if not exists idx_patients_deleted on public.patients(deleted_at);
create index if not exists idx_handovers_deleted on public.handovers(deleted_at);
create index if not exists idx_tasks_deleted on public.tasks(deleted_at);
