-- CIB glossary review site: run once in Supabase > SQL Editor.
-- Two tables. Row Level Security keeps both closed except for what the policies below allow.

-- 1. Reviewers. Anyone signed in can ask to join (approved = false). Hank approves in the Table Editor
--    by setting approved = true and filling `locales` and `code`.
create table if not exists public.reviewers (
  user_id     uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  email       text,
  name        text not null,
  affiliation text,
  asked_locales text[] not null default '{}',     -- what they asked for
  locales     text[] not null default '{}',       -- what Hank grants: e.g. {zh-HK} or {it}; 'en' = domain expert (concept level)
  code        text unique,                        -- short reviewer code used in the data repo, e.g. 'HK1'
  approved    boolean not null default false,
  is_admin    boolean not null default false,
  created_at  timestamptz not null default now()
);
alter table public.reviewers enable row level security;

-- 2. Review decisions: append-only, one row per decision, same fields as reviews/<code>.jsonl in the data repo.
create table if not exists public.reviews (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  user_id     uuid not null default auth.uid() references public.reviewers(user_id),
  gate        text not null check (gate in ('A','B','R')),
  concept_id  text not null check (concept_id ~ '^C[0-9]{5}$'),
  locale      text,
  relation_id text,
  decision    text not null,
  value       jsonb not null default '{}'::jsonb,
  seen        jsonb not null default '{}'::jsonb,
  comment     text not null default '' check (length(comment) <= 2000),
  synced      boolean not null default false,
  check ((gate = 'A' and decision in ('accept','edit','merge','split','reject'))
      or (gate = 'B' and decision in ('approve','edit','reject','unsure') and locale is not null)
      or (gate = 'R' and decision in ('confirm','change','reject')))
);
alter table public.reviews enable row level security;
create index if not exists reviews_concept on public.reviews (concept_id);

-- helper: is the current user an approved reviewer for this language?
create or replace function public.can_review(loc text) returns boolean
language sql stable security definer set search_path = public as $$
  -- loc is a translation locale such as 'zh-HK-written', or null for concept-level (gate A/R) decisions
  select exists (select 1 from reviewers r where r.user_id = auth.uid() and r.approved
                 and (r.is_admin
                      or (loc is null and 'en' = any(r.locales))
                      or regexp_replace(coalesce(loc, ''), '-(written|spoken)$', '') = any(r.locales)));
$$;
create or replace function public.is_reviewer() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from reviewers r where r.user_id = auth.uid() and r.approved);
$$;

-- reviewers: see your own row; approved reviewers see everyone's name and code; ask to join once.
create policy "own row" on public.reviewers for select to authenticated using (user_id = auth.uid() or public.is_reviewer());
create policy "ask to join" on public.reviewers for insert to authenticated
  with check (user_id = auth.uid() and approved = false and is_admin = false and locales = '{}' and code is null);

-- reviews: approved reviewers read all decisions (to see colleagues' views) and add their own, in their languages only.
create policy "read reviews" on public.reviews for select to authenticated using (public.is_reviewer());
create policy "add own review" on public.reviews for insert to authenticated
  with check (user_id = auth.uid() and synced = false and public.can_review(case when gate = 'B' then locale else null end));
-- no update or delete policies: decisions are append-only. A changed mind is a new row; the latest row wins.

grant select, insert on public.reviewers to authenticated;
grant select, insert on public.reviews to authenticated;
grant usage on sequence public.reviews_id_seq to authenticated;

-- the nightly sync job (GitHub Actions, service_role key) reads new decisions and marks them synced
grant select on public.reviewers to service_role;
grant select, update on public.reviews to service_role;
