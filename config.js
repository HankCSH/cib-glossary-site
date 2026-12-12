// Public settings for the review site. The anon key is meant to be public: Row Level Security in
// supabase/schema.sql decides what it can do. Never put the service_role key here.
window.CIB_CONFIG = {
  supabaseUrl: "https://cdhczwvpksorapbazwcm.supabase.co",      // e.g. https://abcdefgh.supabase.co
  supabaseAnonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkaGN6d3Zwa3NvcmFwYmF6d2NtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwOTEyNTQsImV4cCI6MjExMjY2NzI1NH0.rX4GfN7FUozuppqVy7dZ7F2SC_mijr_TVq3UmpvOMpg",  // Project Settings > API > anon public
  githubLogin: false,    // show "Sign in with GitHub" (needs the GitHub provider enabled in Supabase)
};
