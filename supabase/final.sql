-- Apply once after rankings.sql
begin;
alter table public.clip_rankings add column phase text not null default 'pilot';
drop policy "add own ranking" on public.clip_rankings;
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
