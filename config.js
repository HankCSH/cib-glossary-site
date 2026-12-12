// Public settings for the review site. The anon key is meant to be public: Row Level Security in
// supabase/schema.sql decides what it can do. Never put the service_role key here.
window.CIB_CONFIG = {
  supabaseUrl: "",      // e.g. https://abcdefgh.supabase.co
  supabaseAnonKey: "",  // Project Settings > API > anon public
  githubLogin: true,    // show "Sign in with GitHub" (needs the GitHub provider enabled in Supabase)
};
