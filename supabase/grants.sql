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
