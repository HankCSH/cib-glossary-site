-- Clip rankings (reviewers rank 3 voice versions of a clip, blind). Run once in Supabase > SQL Editor, after schema.sql.
-- Same rules as the other review tables: approved reviewers only, in their own languages, append-only, own rows only.

create table if not exists public.clip_rankings (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  user_id     uuid not null default auth.uid() references public.reviewers(user_id),
  clip_id     text not null check (clip_id ~ '^[EP][0-9]{2}-c[1-3]$'),
  locale      text not null check (locale in ('zh-HK','zh-CN','th','it')),
  shown       text[] not null,             -- variant codes in the order shown as Voice A, B, C
  ranks       jsonb  not null,             -- {"<code>": 1|2|3}; equal numbers = "can't tell apart"
  reasons     text[] not null default '{}' check (reasons <@ array['similar','clear']::text[]),
  comment     text not null default '' check (length(comment) <= 2000),
  synced      boolean not null default false,
  check (array_length(shown, 1) between 2 and 4),
  check (jsonb_typeof(ranks) = 'object')
);
alter table public.clip_rankings enable row level security;
create index if not exists clip_rankings_clip on public.clip_rankings (clip_id, locale);

create policy "read own rankings" on public.clip_rankings for select to authenticated using (user_id = auth.uid());
create policy "add own ranking" on public.clip_rankings for insert to authenticated
  with check (user_id = auth.uid() and synced = false and public.can_review(locale));

grant select, insert on public.clip_rankings to authenticated;
grant select, update on public.clip_rankings to service_role;   -- nightly sync
