/* Picks the backend. With VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY set at build time (see .env.example), messages go through
   Supabase and reach the other person's device. Without them the chat runs as a clearly labelled preview on this device only. */
import { createLocalBackend } from './local.js';

export const config = {
  url: (import.meta.env.VITE_SUPABASE_URL || '').trim(),
  anonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim(),
};
export const configured = /^https:\/\/[\w.-]+$/.test(config.url) && config.anonKey.length > 20;

export async function createBackend() {
  if (configured) {
    const { createSupabaseBackend } = await import('./supabase.js');   /* the database client loads only when it is really used */
    return createSupabaseBackend(config);
  }
  return createLocalBackend();
}
