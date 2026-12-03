import "server-only";
import { createClient } from "@supabase/supabase-js";

export function database() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("Set SUPABASE_URL and SUPABASE_SECRET_KEY in the MVP’s .env.local.");
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
