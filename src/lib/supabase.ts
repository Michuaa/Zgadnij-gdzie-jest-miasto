import { createClient } from "@supabase/supabase-js";

export function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Uzupełnij NEXT_PUBLIC_SUPABASE_URL oraz SUPABASE_SECRET_KEY (albo SUPABASE_SERVICE_ROLE_KEY) w pliku .env.local.");
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}