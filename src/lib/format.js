export function timeAgo(iso) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  if (diff < 60) return '방금'
  if (diff < 3600) return `${Math.floor(diff / 60)}분 전`
  if (diff < 86400) return `${Math.floor(diff / 3600)}시간 전`
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}일 전`
  const d = new Date(iso)
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleDateString('ko-KR', sameYear ? { month: 'long', day: 'numeric' } : undefined)
}

export function formatBytes(n) {
  if (!n && n !== 0) return ''
  if (n < 1024) return `${n}B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)}KB`
  return `${(n / 1024 / 1024).toFixed(1)}MB`
}

const URL_RE = /https?:\/\/[^\s<>"']+/i
export function extractFirstUrl(text) {
  const m = (text || '').match(URL_RE)
  return m ? m[0].replace(/[).,!?]+$/, '') : null
}

export function friendlyError(err) {
  const msg = err?.message || String(err || '')
  if (/Database error saving new user|email domain not allowed/i.test(msg))
    return '회사 이메일로만 가입할 수 있습니다.'
  if (/Invalid login credentials/i.test(msg))
    return '이메일 또는 비밀번호가 올바르지 않습니다.'
  if (/Email not confirmed/i.test(msg))
    return '이메일 인증이 아직 안 됐습니다. 가입할 때 받은 메일의 링크를 먼저 눌러 주세요.'
  if (/already registered|already been registered/i.test(msg))
    return '이미 가입된 이메일입니다. 로그인하거나 비밀번호 찾기를 이용해 주세요.'
  if (/Password should be at least|weak password/i.test(msg))
    return '비밀번호가 너무 짧거나 쉽습니다. 8자 이상으로 더 어렵게 정해 주세요.'
  if (/should be different from the old password/i.test(msg))
    return '이전과 다른 비밀번호로 정해 주세요.'
  if (/rate limit|too many/i.test(msg))
    return '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.'
  if (/row-level security|permission denied/i.test(msg))
    return '권한이 없습니다.'
  if (/exceeded the maximum allowed size|Payload too large/i.test(msg))
    return '파일이 너무 큽니다. (최대 50MB)'
  return msg || '알 수 없는 오류가 발생했습니다.'
}
