# CIB Deep Translation · Glossary review site

Public review site for the CIB Deep Translation glossary (CIB Sebestyén Future Leaders Award project).
Experts browse concepts, definitions, draft translations (Cantonese, Putonghua, Thai, Italian; written and spoken)
and short context lines from the CIB talks, and record decisions. No transcripts are published here.

- **Data** (`data/`) is exported from the private data repo with `scripts/export_site.py`. Do not edit by hand.
- **Decisions** go to Supabase (`reviews` table, append-only) and are synced back into the data repo as
  `reviews/<code>.jsonl` records, where `apply_reviews.py` turns them into the approved glossary.
- Plain HTML/JS, no build step, no third-party CDN (the Supabase client is vendored in `vendor/`), so the page
  does not depend on hosts that may be blocked in mainland China.

## One-time setup (project lead)

1. **Supabase SQL**: open the project > SQL Editor > paste `supabase/schema.sql` > Run.
2. **Auth URLs**: Authentication > URL Configuration
   - Site URL: `https://hankcsh.github.io/cib-glossary-site/`
   - Redirect URLs: add `https://hankcsh.github.io/cib-glossary-site/**`
3. **Keys**: put the Project URL and the *anon public* key into `config.js`. Never the `service_role` key.
4. **Email for reviewers**: Supabase's built-in mailer only sends to members of your Supabase team, max 2 per hour.
   Before inviting reviewers, set Authentication > Emails > SMTP Settings to a transactional mail service
   (e.g. Brevo or Resend free tier).
5. **GitHub sign-in (optional)**: Authentication > Providers > GitHub, with a GitHub OAuth app whose callback is
   `https://<project>.supabase.co/auth/v1/callback`.

## Approving reviewers

Reviewers sign in and press *Ask to join* (name, affiliation, languages). In Supabase > Table Editor > `reviewers`,
set for that row: `approved = true`, `locales` (e.g. `{zh-HK}`, `{it}`, or `{en}` for domain experts who check
definitions) and a short `code` (e.g. `HK1`). Make yourself `is_admin = true`.

Locale codes: `zh-HK`, `zh-CN`, `th`, `it`; each covers both the written and the spoken form. `en` = concept level.

## Local preview

    python3 -m http.server 8000   # then open http://localhost:8000
