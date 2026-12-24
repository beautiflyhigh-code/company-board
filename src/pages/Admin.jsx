import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '../supabase'
import { useAuth } from '../context/AuthContext'
import { friendlyError } from '../lib/format'
import Avatar from '../components/Avatar'

function Members() {
  const { allMembers, user, refreshMembers } = useAuth()
  const [q, setQ] = useState('')
  const update = async (m, patch, msg) => {
    if (msg && !confirm(msg)) return
    const { error } = await supabase.from('profiles').update(patch).eq('id', m.id)
    if (error) alert(friendlyError(error))
    refreshMembers()
  }
  const list = allMembers.filter((m) => !q || `${m.display_name} ${m.email} ${m.department || ''}`.includes(q))
  return (
    <>
      <input className="search" placeholder="이름·이메일·부서 검색" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="admin-list">
        {list.map((m) => (
          <li key={m.id} className={m.is_active ? '' : 'inactive'}>
            <Avatar profile={m} size={36} />
            <div className="grow">
              <strong>{m.display_name}</strong> {m.role === 'admin' && <span className="badge">관리자</span>}
              {!m.is_active && <span className="badge gray">비활성</span>}
              <small className="muted block">{m.email}{m.department && ` · ${m.department}`}</small>
            </div>
            {m.id !== user.id && (
              <div className="row tight">
                <button className="btn small ghost"
                  onClick={() => update(m, { role: m.role === 'admin' ? 'member' : 'admin' },
                    m.role === 'admin' ? `${m.display_name}님의 관리자 권한을 해제할까요?` : `${m.display_name}님을 관리자로 지정할까요?`)}>
                  {m.role === 'admin' ? '관리자 해제' : '관리자 지정'}
                </button>
                <button className={`btn small ${m.is_active ? 'danger' : 'ghost'}`}
                  onClick={() => update(m, { is_active: !m.is_active },
                    m.is_active ? `${m.display_name}님을 비활성화할까요? 더 이상 게시판을 볼 수 없게 됩니다.` : null)}>
                  {m.is_active ? '비활성화' : '다시 활성화'}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}

function Categories() {
  const { categories, refreshCategories } = useAuth()
  const [name, setName] = useState('')
  const run = async (promise) => {
    const { error } = await promise
    if (error) alert(friendlyError(error))
    refreshCategories()
  }
  const add = (e) => {
    e.preventDefault()
    if (!name.trim()) return
    const max = Math.max(0, ...categories.map((c) => c.sort_order))
    run(supabase.from('categories').insert({ name: name.trim(), sort_order: max + 1 }))
    setName('')
  }
  const move = async (i, dir) => {
    const order = [...categories]
    const j = i + dir
    if (!order[j]) return
    ;[order[i], order[j]] = [order[j], order[i]]
    const results = await Promise.all(order.map((c, idx) => c.sort_order === idx ? null
      : supabase.from('categories').update({ sort_order: idx }).eq('id', c.id)))
    const failed = results.find((r) => r?.error)
    if (failed) alert(friendlyError(failed.error))
    refreshCategories()
  }
  return (
    <>
      <form className="row" onSubmit={add}>
        <input className="grow" placeholder="새 카테고리 이름" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} />
        <button className="btn primary">추가</button>
      </form>
      <ul className="admin-list">
        {categories.map((c, i) => (
          <li key={c.id}>
            <div className="grow">
              <strong>{c.name}</strong>
              <label className="check small">
                <input type="checkbox" checked={c.admin_only}
                  onChange={() => run(supabase.from('categories').update({ admin_only: !c.admin_only }).eq('id', c.id))} />
                관리자만 글쓰기
              </label>
            </div>
            <div className="row tight">
              <button className="btn small ghost" onClick={() => move(i, -1)} disabled={i === 0}>▲</button>
              <button className="btn small ghost" onClick={() => move(i, 1)} disabled={i === categories.length - 1}>▼</button>
              <button className="btn small ghost" onClick={() => {
                const n = prompt('카테고리 이름', c.name)
                if (n && n.trim()) run(supabase.from('categories').update({ name: n.trim() }).eq('id', c.id))
              }}>이름 변경</button>
              <button className="btn small danger" onClick={() => {
                if (confirm(`"${c.name}" 카테고리를 삭제할까요? 이 카테고리의 글은 남고, 카테고리만 비게 됩니다.`))
                  run(supabase.from('categories').delete().eq('id', c.id))
              }}>삭제</button>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

function Signup() {
  const [domains, setDomains] = useState(null)
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    supabase.from('app_settings').select('allowed_domains').eq('id', 1).single()
      .then(({ data }) => setDomains((data?.allowed_domains || []).join(', ')))
  }, [])
  const save = async (e) => {
    e.preventDefault()
    const list = domains.split(/[\s,]+/).map((d) => d.trim().replace(/^@/, '').toLowerCase()).filter(Boolean)
    const { error } = await supabase.from('app_settings').update({ allowed_domains: list }).eq('id', 1)
    if (error) return alert(friendlyError(error))
    setDomains(list.join(', '))
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }
  if (domains === null) return <div className="spinner" />
  return (
    <form className="form" onSubmit={save}>
      <label className="field">
        <span>가입을 허용할 회사 이메일 도메인 (쉼표로 구분)</span>
        <input placeholder="예: mycompany.co.kr, mycompany.com" value={domains} onChange={(e) => setDomains(e.target.value)} />
      </label>
      <p className="muted small">
        비워 두면 누구나 가입할 수 있습니다. 도메인을 넣으면 그 주소의 이메일만 새로 가입할 수 있고,
        이미 가입한 회원은 영향을 받지 않습니다.
      </p>
      <button className="btn primary">{saved ? '저장됨 ✓' : '저장'}</button>
    </form>
  )
}

const TABS = { members: '회원', categories: '카테고리', signup: '가입 설정' }

export default function Admin() {
  const { isAdmin } = useAuth()
  const [tab, setTab] = useState('members')
  if (!isAdmin) return <Navigate to="/" replace />
  return (
    <div className="admin">
      <h2 className="page-title">관리자</h2>
      <div className="tabs">
        {Object.entries(TABS).map(([k, label]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>
      {tab === 'members' && <Members />}
      {tab === 'categories' && <Categories />}
      {tab === 'signup' && <Signup />}
    </div>
  )
}
