-- After final.sql. Retain all rows and prevent pilot clients writing final data.
begin;
drop policy if exists "add final ranking" on public.clip_rankings;
drop policy if exists "add own ranking" on public.clip_rankings;
create policy "add own ranking" on public.clip_rankings for insert to authenticated
  with check (phase = 'pilot' and user_id = auth.uid() and not synced and public.can_review(locale));
commit;
