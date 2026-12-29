import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';
export const AUTH_DOMAIN = (import.meta.env.VITE_AUTH_DOMAIN as string | undefined)?.trim() || 'oncshifts.local';

export const isCloudConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase: SupabaseClient | null = isCloudConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;

/**
 * Non-tech friendly username -> Supabase Auth pseudo-email mapping.
 * Doctors just type "dr.omar" instead of an email address.
 */
export function usernameToEmail(username: string): string {
  const clean = username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
  if (clean.includes('@')) return clean;
  return `${clean}@${AUTH_DOMAIN}`;
}

export const PHOTO_BUCKET = 'lab-photos';
