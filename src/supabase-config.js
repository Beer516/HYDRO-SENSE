

const SUPABASE_URL = 'https://ukjslgutblhlpomvlppb.supabase.co';

const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_heb_fGVtA0Dvy92jpoonyg_JxLWUfbo';

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

window.supabaseClient = supabaseClient;
