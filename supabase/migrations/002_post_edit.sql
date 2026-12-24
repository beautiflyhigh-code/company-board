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
