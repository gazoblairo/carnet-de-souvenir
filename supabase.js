const SUPABASE_URL = "https://nknycmikjqfiaosewpzb.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_8VbJ5c32-NVCDwRRXOGUNA_WfgfpyuE";   // utilisez la clé publique du projet Supabase
window.carnetSupabaseConfig = Object.freeze({ url: SUPABASE_URL, publishableKey: SUPABASE_ANON_KEY });

if (window.supabase && typeof window.supabase.createClient === 'function') {
  window.supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  window.carnetSupabaseClientIsLive = true;
  window.supabaseScriptLoaded = true;
  console.log("✅ Supabase connecté !");
} else {
  window.supabaseClient = null;
  window.carnetSupabaseClientIsLive = false;
  window.supabaseScriptLoaded = false;
  console.warn('Supabase script chargé, mais la bibliothèque Supabase n\'est pas disponible.');
}
