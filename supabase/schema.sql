-- =====================================================================
-- 사내 소통 게시판 · Supabase 스키마
-- 사용법: Supabase 대시보드 > SQL Editor > New query 에 이 파일 전체를
--         붙여 넣고 Run. 새 프로젝트에서 한 번만 실행합니다.
-- 처음 가입한 사람이 자동으로 관리자가 됩니다.
-- =====================================================================

-- 1. 가입 설정 ---------------------------------------------------------
create table public.app_settings (
  id int primary key default 1 check (id = 1),
  -- 비어 있으면 누구나 가입 가능. 예: {mycompany.co.kr}
  allowed_domains text[] not null default '{}'
);
insert into public.app_settings (id) values (1);

-- 2. 회원 --------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text not null,
  display_name text not null,
  department text,
  avatar_path text,
  role text not null default 'member' check (role in ('member', 'admin')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function public.is_active_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_active)
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and is_active and role = 'admin')
$$;

-- 회사 이메일 도메인 검사 (가입 직전)
create or replace function public.check_signup_domain() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  domains text[];
  email_domain text := lower(split_part(new.email, '@', 2));
begin
  select allowed_domains into domains from public.app_settings where id = 1;
  if coalesce(cardinality(domains), 0) > 0
     and not exists (
       select 1 from unnest(domains) d
       where lower(trim(leading '@' from trim(d))) = email_domain
     ) then
    raise exception 'email domain not allowed';
  end if;
  return new;
end $$;

-- 가입하면 프로필 자동 생성 (첫 가입자는 관리자)
create or replace function public.create_profile_for_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name, role)
  values (
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
             split_part(new.email, '@', 1)),
    case when exists (select 1 from public.profiles) then 'member' else 'admin' end
  );
  return new;
end $$;

create trigger on_auth_user_before_insert
  before insert on auth.users
  for each row execute function public.check_signup_domain();

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

-- 일반 회원은 자기 역할·활성 상태를 바꿀 수 없음
create or replace function public.guard_profile_changes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin()
     and (new.role is distinct from old.role
          or new.is_active is distinct from old.is_active
          or new.email is distinct from old.email) then
    raise exception '관리자만 변경할 수 있는 항목입니다.';
  end if;
  return new;
end $$;

create trigger guard_profile_changes
  before update on public.profiles
  for each row execute function public.guard_profile_changes();

-- 3. 카테고리 ----------------------------------------------------------
create table public.categories (
  id bigint generated always as identity primary key,
  name text not null unique,
  sort_order int not null default 0,
  admin_only boolean not null default false,  -- 관리자만 글쓰기 (공지 등)
  created_at timestamptz not null default now()
);
insert into public.categories (name, sort_order, admin_only) values
  ('공지', 0, true), ('자유', 1, false), ('자료실', 2, false), ('사진', 3, false);

-- 4. 게시글 · 첨부 ------------------------------------------------------
create table public.posts (
  id bigint generated always as identity primary key,
  author_id uuid not null default auth.uid() references public.profiles on delete cascade,
  category_id bigint references public.categories on delete set null,
  body text not null default '',
  link_url text,
  link_preview jsonb,
  is_pinned boolean not null default false,
  created_at timestamptz not null default now()
);
create index posts_feed_idx on public.posts (is_pinned desc, created_at desc);
create index posts_category_idx on public.posts (category_id, created_at desc);
create index posts_author_idx on public.posts (author_id, created_at desc);

-- 공지 고정과 작성자 변경은 관리자만
create or replace function public.guard_post_changes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' and new.is_pinned then
    raise exception '공지 고정은 관리자만 할 수 있습니다.';
  end if;
  if tg_op = 'UPDATE' and (new.is_pinned is distinct from old.is_pinned
                           or new.author_id is distinct from old.author_id) then
    raise exception '관리자만 변경할 수 있는 항목입니다.';
  end if;
  return new;
end $$;

create trigger guard_post_changes
  before insert or update on public.posts
  for each row execute function public.guard_post_changes();

create table public.post_attachments (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.posts on delete cascade,
  kind text not null check (kind in ('image', 'video', 'file')),
  storage_path text not null,
  file_name text not null,
  mime_type text,
  size_bytes bigint,
  width int,
  height int,
  sort_order int not null default 0
);
create index post_attachments_post_idx on public.post_attachments (post_id, sort_order);

-- 5. 댓글 · 좋아요 · 저장 · 멘션 ----------------------------------------
create table public.comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.posts on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles on delete cascade,
  parent_id bigint references public.comments on delete cascade,
  body text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now()
);
create index comments_post_idx on public.comments (post_id, created_at);

create table public.post_likes (
  post_id bigint not null references public.posts on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.comment_likes (
  comment_id bigint not null references public.comments on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

create table public.bookmarks (
  post_id bigint not null references public.posts on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.mentions (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.posts on delete cascade,
  comment_id bigint references public.comments on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now()
);

-- 6. 알림 --------------------------------------------------------------
create table public.notifications (
  id bigint generated always as identity primary key,
  recipient_id uuid not null references public.profiles on delete cascade,
  actor_id uuid not null references public.profiles on delete cascade,
  type text not null check (type in ('comment', 'reply', 'mention', 'like')),
  post_id bigint references public.posts on delete cascade,
  comment_id bigint references public.comments on delete cascade,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_recipient_idx on public.notifications (recipient_id, created_at desc);

create or replace function public.notify_on_comment() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  post_author uuid;
  parent_author uuid;
begin
  select author_id into post_author from public.posts where id = new.post_id;
  if new.parent_id is not null then
    select author_id into parent_author from public.comments where id = new.parent_id;
    if parent_author is not null and parent_author <> new.author_id then
      insert into public.notifications (recipient_id, actor_id, type, post_id, comment_id)
      values (parent_author, new.author_id, 'reply', new.post_id, new.id);
    end if;
  end if;
  if post_author is not null and post_author <> new.author_id
     and post_author is distinct from parent_author then
    insert into public.notifications (recipient_id, actor_id, type, post_id, comment_id)
    values (post_author, new.author_id, 'comment', new.post_id, new.id);
  end if;
  return new;
end $$;

create trigger notify_on_comment
  after insert on public.comments
  for each row execute function public.notify_on_comment();

create or replace function public.notify_on_like() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  post_author uuid;
begin
  if tg_op = 'INSERT' then
    select author_id into post_author from public.posts where id = new.post_id;
    if post_author is not null and post_author <> new.user_id then
      insert into public.notifications (recipient_id, actor_id, type, post_id)
      values (post_author, new.user_id, 'like', new.post_id);
    end if;
    return new;
  else
    delete from public.notifications
    where type = 'like' and actor_id = old.user_id and post_id = old.post_id;
    return old;
  end if;
end $$;

create trigger notify_on_like
  after insert or delete on public.post_likes
  for each row execute function public.notify_on_like();

create or replace function public.notify_on_mention() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and new.user_id <> auth.uid() then
    insert into public.notifications (recipient_id, actor_id, type, post_id, comment_id)
    values (new.user_id, auth.uid(), 'mention', new.post_id, new.comment_id);
  end if;
  return new;
end $$;

create trigger notify_on_mention
  after insert on public.mentions
  for each row execute function public.notify_on_mention();

-- 실시간 알림
alter publication supabase_realtime add table public.notifications;

-- 7. 권한 규칙 (RLS) ----------------------------------------------------
alter table public.app_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.posts enable row level security;
alter table public.post_attachments enable row level security;
alter table public.comments enable row level security;
alter table public.post_likes enable row level security;
alter table public.comment_likes enable row level security;
alter table public.bookmarks enable row level security;
alter table public.mentions enable row level security;
alter table public.notifications enable row level security;

-- 가입 설정: 관리자만
create policy "settings_admin_read" on public.app_settings
  for select to authenticated using (public.is_admin());
create policy "settings_admin_update" on public.app_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- 회원: 활성 회원끼리 조회, 본인 수정, 관리자 수정
create policy "profiles_read" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_active_member());
create policy "profiles_update_self" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "profiles_update_admin" on public.profiles
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- 카테고리: 조회는 회원, 관리는 관리자
create policy "categories_read" on public.categories
  for select to authenticated using (public.is_active_member());
create policy "categories_admin_insert" on public.categories
  for insert to authenticated with check (public.is_admin());
create policy "categories_admin_update" on public.categories
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "categories_admin_delete" on public.categories
  for delete to authenticated using (public.is_admin());

-- 게시글
create policy "posts_read" on public.posts
  for select to authenticated using (public.is_active_member());
create policy "posts_insert" on public.posts
  for insert to authenticated with check (
    author_id = auth.uid() and public.is_active_member()
    and (posts.category_id is null or public.is_admin()
         or not exists (select 1 from public.categories c
                        where c.id = posts.category_id and c.admin_only))
  );
create policy "posts_update" on public.posts
  for update to authenticated
  using (public.is_active_member() and (author_id = auth.uid() or public.is_admin()))
  with check (author_id = auth.uid() or public.is_admin());
create policy "posts_delete" on public.posts
  for delete to authenticated
  using (public.is_active_member() and (author_id = auth.uid() or public.is_admin()));

-- 첨부
create policy "attachments_read" on public.post_attachments
  for select to authenticated using (public.is_active_member());
create policy "attachments_insert" on public.post_attachments
  for insert to authenticated with check (
    public.is_active_member() and exists (
      select 1 from public.posts p
      where p.id = post_attachments.post_id and p.author_id = auth.uid())
  );
create policy "attachments_delete" on public.post_attachments
  for delete to authenticated using (
    public.is_admin() or exists (
      select 1 from public.posts p
      where p.id = post_attachments.post_id and p.author_id = auth.uid())
  );

-- 댓글
create policy "comments_read" on public.comments
  for select to authenticated using (public.is_active_member());
create policy "comments_insert" on public.comments
  for insert to authenticated with check (
    author_id = auth.uid() and public.is_active_member()
    and (comments.parent_id is null or exists (
      select 1 from public.comments pc
      where pc.id = comments.parent_id and pc.post_id = comments.post_id))
  );
create policy "comments_update" on public.comments
  for update to authenticated
  using (author_id = auth.uid() and public.is_active_member())
  with check (author_id = auth.uid());
create policy "comments_delete" on public.comments
  for delete to authenticated
  using (public.is_active_member() and (author_id = auth.uid() or public.is_admin()));

-- 좋아요 · 저장
create policy "post_likes_read" on public.post_likes
  for select to authenticated using (public.is_active_member());
create policy "post_likes_insert" on public.post_likes
  for insert to authenticated with check (user_id = auth.uid() and public.is_active_member());
create policy "post_likes_delete" on public.post_likes
  for delete to authenticated using (user_id = auth.uid());

create policy "comment_likes_read" on public.comment_likes
  for select to authenticated using (public.is_active_member());
create policy "comment_likes_insert" on public.comment_likes
  for insert to authenticated with check (user_id = auth.uid() and public.is_active_member());
create policy "comment_likes_delete" on public.comment_likes
  for delete to authenticated using (user_id = auth.uid());

create policy "bookmarks_read_own" on public.bookmarks
  for select to authenticated using (user_id = auth.uid());
create policy "bookmarks_insert" on public.bookmarks
  for insert to authenticated with check (user_id = auth.uid() and public.is_active_member());
create policy "bookmarks_delete" on public.bookmarks
  for delete to authenticated using (user_id = auth.uid());

-- 멘션: 자기 글·댓글에서만 만들 수 있음
create policy "mentions_read" on public.mentions
  for select to authenticated using (public.is_active_member());
create policy "mentions_insert" on public.mentions
  for insert to authenticated with check (
    public.is_active_member() and (
      (mentions.comment_id is null and exists (
        select 1 from public.posts p
        where p.id = mentions.post_id and p.author_id = auth.uid()))
      or
      (mentions.comment_id is not null and exists (
        select 1 from public.comments c
        where c.id = mentions.comment_id and c.post_id = mentions.post_id
          and c.author_id = auth.uid()))
    )
  );

-- 알림: 본인 것만 (생성은 위 트리거가 담당)
create policy "notifications_read_own" on public.notifications
  for select to authenticated using (recipient_id = auth.uid());
create policy "notifications_update_own" on public.notifications
  for update to authenticated using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());
create policy "notifications_delete_own" on public.notifications
  for delete to authenticated using (recipient_id = auth.uid());

-- 8. 파일 저장소 (비공개 버킷, 파일당 50MB) -----------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('media', 'media', false, 52428800);

create policy "media_read_members" on storage.objects
  for select to authenticated
  using (bucket_id = 'media' and public.is_active_member());

create policy "media_upload_own_folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'media' and public.is_active_member()
              and (storage.foldername(name))[1] = auth.uid()::text);

create policy "media_delete_own_or_admin" on storage.objects
  for delete to authenticated
  using (bucket_id = 'media'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
-- =====================================================================
-- 로그인한 회원(authenticated)에게 테이블 접근 권한 주기
-- 최근 Supabase 프로젝트는 SQL 로 만든 테이블에 이 권한을 자동으로 주지 않습니다.
-- 실제로 누가 무엇을 볼 수 있는지는 schema.sql 의 RLS 규칙이 정합니다.
-- 로그인하지 않은 사람(anon)에게는 권한을 주지 않습니다.
-- 여러 번 실행해도 괜찮습니다.
-- =====================================================================
grant usage on schema public to authenticated;

grant select, insert, update, delete on
  public.app_settings, public.profiles, public.categories, public.posts,
  public.post_attachments, public.comments, public.post_likes, public.comment_likes,
  public.bookmarks, public.mentions, public.notifications
to authenticated;

grant usage, select on all sequences in schema public to authenticated;

grant execute on function public.is_admin(), public.is_active_member() to authenticated;


-- =====================================================================
-- 002 · 게시물 수정 기능
-- SQL Editor 에서 실행. 여러 번 실행해도 괜찮습니다.
-- =====================================================================

-- 수정한 시각 ("수정됨" 표시용)
alter table public.posts add column if not exists edited_at timestamptz;

-- 공지 고정·작성자 변경은 관리자만, 관리자 전용 카테고리로 옮기는 것도 관리자만
create or replace function public.guard_post_changes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' and new.is_pinned then
    raise exception '공지 고정은 관리자만 할 수 있습니다.';
  end if;
  if tg_op = 'UPDATE' then
    if new.is_pinned is distinct from old.is_pinned
       or new.author_id is distinct from old.author_id then
      raise exception '관리자만 변경할 수 있는 항목입니다.';
    end if;
    if new.category_id is distinct from old.category_id and exists (
         select 1 from public.categories c where c.id = new.category_id and c.admin_only) then
      raise exception '이 카테고리에는 관리자만 글을 쓸 수 있습니다.';
    end if;
  end if;
  return new;
end $$;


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
