-- =====================================================================
-- 003 · 24시간 소식 (스토리)
-- SQL Editor 에서 실행. 여러 번 실행해도 괜찮습니다.
-- =====================================================================

create table if not exists public.stories (
  id bigint generated always as identity primary key,
  author_id uuid not null default auth.uid() references public.profiles on delete cascade,
  kind text not null check (kind in ('image', 'video')),
  storage_path text not null,
  caption text check (char_length(caption) <= 200),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours'
);
create index if not exists stories_active_idx on public.stories (expires_at, created_at);

create table if not exists public.story_views (
  story_id bigint not null references public.stories on delete cascade,
  viewer_id uuid not null default auth.uid() references public.profiles on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);

-- 올린 시각·만료 시각은 서버가 정함 (24시간 고정)
create or replace function public.set_story_times() returns trigger
language plpgsql as $$
begin
  new.created_at := now();
  new.expires_at := now() + interval '24 hours';
  return new;
end $$;

drop trigger if exists set_story_times on public.stories;
create trigger set_story_times
  before insert on public.stories
  for each row execute function public.set_story_times();

alter table public.stories enable row level security;
alter table public.story_views enable row level security;

-- 소식: 회원은 만료 전 소식만, 작성자는 자기 만료 소식도(파일 정리용) 볼 수 있음
drop policy if exists "stories_read" on public.stories;
create policy "stories_read" on public.stories
  for select to authenticated
  using (public.is_active_member() and (expires_at > now() or author_id = auth.uid()));

drop policy if exists "stories_insert" on public.stories;
create policy "stories_insert" on public.stories
  for insert to authenticated
  with check (author_id = auth.uid() and public.is_active_member());

drop policy if exists "stories_delete" on public.stories;
create policy "stories_delete" on public.stories
  for delete to authenticated
  using (author_id = auth.uid() or public.is_admin());

-- 본 기록: 본인 기록, 그리고 소식 작성자는 누가 봤는지 볼 수 있음
drop policy if exists "story_views_read" on public.story_views;
create policy "story_views_read" on public.story_views
  for select to authenticated
  using (viewer_id = auth.uid() or exists (
    select 1 from public.stories s
    where s.id = story_views.story_id and s.author_id = auth.uid()));

drop policy if exists "story_views_insert" on public.story_views;
create policy "story_views_insert" on public.story_views
  for insert to authenticated
  with check (viewer_id = auth.uid() and public.is_active_member());

grant select, insert, delete on public.stories to authenticated;
grant select, insert on public.story_views to authenticated;
grant usage, select on all sequences in schema public to authenticated;
