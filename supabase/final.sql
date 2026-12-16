-- Apply or reapply after rankings.sql
begin;
alter table public.clip_rankings add column if not exists phase text not null default 'pilot';
alter table public.clip_rankings drop constraint if exists final_clip_catalog;
-- Preserve pilot history, including any legacy IDs outside the final corpus.
alter table public.clip_rankings add constraint final_clip_catalog check (
  phase = 'pilot' or (phase = 'final' and clip_id in (
    'E08-c1', 'E08-c2', 'E08-c3', 'P38-c1', 'P38-c2', 'P38-c3',
    'P32-c1', 'P32-c2', 'P32-c3', 'E18-c1', 'E18-c2', 'E18-c3',
    'P10-c1', 'P10-c2', 'P10-c3', 'P08-c1', 'P08-c2', 'P08-c3',
    'P18-c1', 'P18-c2', 'P18-c3', 'P43-c1', 'P43-c2', 'P43-c3',
    'E22-c1', 'E22-c2', 'E22-c3', 'E13-c1', 'E13-c2', 'E13-c3',
    'P03-c1', 'P03-c2', 'P03-c3', 'E19-c1', 'E19-c2', 'E19-c3',
    'P31-c1', 'P31-c2', 'P31-c3', 'P57-c1', 'P57-c2', 'P57-c3',
    'P25-c1', 'P25-c2', 'P25-c3', 'P01-c1', 'P01-c2', 'P01-c3',
    'E04-c1', 'E04-c2', 'E04-c3', 'P29-c1', 'P29-c2', 'P29-c3',
    'P02-c1', 'P02-c2', 'P02-c3', 'P36-c1', 'P36-c2', 'P36-c3',
    'P23-c1', 'P23-c2', 'P23-c3', 'E06-c1', 'E06-c2', 'E06-c3',
    'E24-c1', 'E24-c2', 'E24-c3', 'P27-c1', 'P27-c2', 'P27-c3',
    'P28-c1', 'P28-c2', 'P28-c3', 'P16-c1', 'P16-c2', 'P16-c3',
    'P15-c1', 'P15-c2', 'P15-c3', 'P37-c1', 'P37-c2', 'P37-c3',
    'P19-c1', 'P19-c2', 'P19-c3', 'P39-c1', 'P39-c2', 'P39-c3'
  ))
);
drop policy if exists "add final ranking" on public.clip_rankings;
drop policy if exists "add own ranking"  on public.clip_rankings;
create policy "add final ranking" on public.clip_rankings for insert to authenticated
with check (user_id = auth.uid() and not synced and public.can_review(locale)
  and phase = 'final' and cardinality(shown)=3
  and shown @> case locale
    when 'zh-HK' then array['v-hk-2','v-hk-5','v-hk-7']
    when 'zh-CN' then array['v-cn-2','v-cn-5','v-cn-7']
    when 'it' then array['v-it-2','v-it-5','v-it-7']
    when 'th' then array['v-th-2','v-th-5','v-th-7']
  end
  and ranks ?& shown and ranks - shown = '{}'::jsonb
  and ranks->shown[1] in ('1'::jsonb,'2'::jsonb,'3'::jsonb)
  and ranks->shown[2] in ('1'::jsonb,'2'::jsonb,'3'::jsonb)
  and ranks->shown[3] in ('1'::jsonb,'2'::jsonb,'3'::jsonb)
  and '1'::jsonb in (ranks->shown[1],ranks->shown[2],ranks->shown[3]));
commit;
