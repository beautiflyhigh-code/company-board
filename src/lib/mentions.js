const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// 본문에 "@이름" 으로 등장한 회원 목록
export function findMentionedMembers(text, members) {
  if (!text) return []
  return members.filter((m) =>
    new RegExp(`@${escapeRe(m.display_name)}(?=$|[\\s.,!?:;)])`).test(text)
  )
}
