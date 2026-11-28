/* ==========================================================================
   supabase.js – connection to the Supabase project (Lab 4, Part A)

   Replace the two values below with your own:
   Supabase dashboard → Project Settings → API (or "API Keys")
     • Project URL
     • publishable key  /  legacy "anon public" key

   The anon / publishable key is SAFE to publish: it can only do what the
   Row Level Security policies in database/database.sql allow.
   NEVER put the service_role key or the database password here.
   ========================================================================== */

const SUPABASE_URL = "https://pnatwpzjynnetwieyjoj.supabase.co";
const SUPABASE_KEY = "sb_publishable_LEEOi2p5eVsigWIEHghgIw_vv-knVQb";

const SUPABASE_CONFIGURED =
    SUPABASE_URL.startsWith("https://") && !SUPABASE_KEY.startsWith("YOUR_");

const supabaseClient = window.supabase.createClient(
    SUPABASE_CONFIGURED ? SUPABASE_URL : "https://placeholder.supabase.co",
    SUPABASE_CONFIGURED ? SUPABASE_KEY : "placeholder-key"
);
