-- Clip reviews (Part B: blind voice A/B, Part C: 90 clips). Run once in Supabase > SQL Editor, after schema.sql.
-- Same rules as glossary reviews: approved reviewers only, in their own languages, append-only.

create table if not exists public.clip_ratings (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  user_id     uuid not null default auth.uid() references public.reviewers(user_id),
  clip_id     text not null check (clip_id ~ '^[EP][0-9]{2}-c[1-3]$'),
  locale      text not null check (locale in ('zh-HK','zh-CN','th','it')),
  mode        text not null check (mode in ('score','ab')),
  variant     text not null check (variant ~ '^[a-z0-9-]{1,40}$'),  -- the translated version rated (in A/B: the pair, e.g. 'v3-v7')
  scores      jsonb not null default '{}'::jsonb,   -- {similarity, naturalness, pronunciation, timing, audio, overall}: 1-5 each
  preferred   text check (preferred in ('A','B','same')),           -- A/B mode only
  issues      jsonb not null default '[]'::jsonb,   -- [{t: seconds, issue, fix, severity: minor|major|critical}]
  comment     text not null default '' check (length(comment) <= 2000),
  synced      boolean not null default false,
  check ((mode = 'score' and preferred is null) or (mode = 'ab' and preferred is not null))
);
alter table public.clip_ratings enable row level security;
create index if not exists clip_ratings_clip on public.clip_ratings (clip_id);

-- reviewers read only their own clip ratings (keeps the A/B blind and independent), and add ratings in their languages
create policy "read own clip ratings" on public.clip_ratings for select to authenticated using (user_id = auth.uid());
create policy "add own clip rating" on public.clip_ratings for insert to authenticated
  with check (user_id = auth.uid() and synced = false and public.can_review(locale));

grant select, insert on public.clip_ratings to authenticated;
grant usage on sequence public.clip_ratings_id_seq to authenticated;
grant select, update on public.clip_ratings to service_role;   -- nightly sync
