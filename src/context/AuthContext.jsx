import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { supabase } from '../supabase'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined) // undefined = 확인 중
  const [profile, setProfile] = useState(undefined)
  const [members, setMembers] = useState([])
  const [categories, setCategories] = useState([])
  const [unread, setUnread] = useState(0)
  const [recovering, setRecovering] = useState(false) // 비밀번호 재설정 링크로 들어온 상태
  const userId = session?.user?.id

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const refreshProfile = useCallback(async () => {
    if (!userId) { setProfile(null); return }
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    setProfile(data || null)
  }, [userId])

  const refreshMembers = useCallback(async () => {
    const { data } = await supabase
      .from('profiles')
      .select('id, display_name, department, avatar_path, role, is_active, email, created_at')
      .order('display_name')
    setMembers(data || [])
  }, [])

  const refreshCategories = useCallback(async () => {
    const { data } = await supabase.from('categories').select('*').order('sort_order').order('id')
    setCategories(data || [])
  }, [])

  const refreshUnread = useCallback(async () => {
    if (!userId) return
    const { count } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', userId)
      .eq('is_read', false)
    setUnread(count || 0)
  }, [userId])

  useEffect(() => { refreshProfile() }, [refreshProfile])

  useEffect(() => {
    if (!profile?.is_active) return
    refreshMembers()
    refreshCategories()
    refreshUnread()
  }, [profile?.is_active, refreshMembers, refreshCategories, refreshUnread])

  // 새 알림 실시간 수신
  useEffect(() => {
    if (!userId || !profile?.is_active) return
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${userId}` },
        () => refreshUnread()
      )
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [userId, profile?.is_active, refreshUnread])

  const value = {
    session,
    user: session?.user || null,
    profile,
    isAdmin: profile?.role === 'admin' && profile?.is_active,
    members: members.filter((m) => m.is_active),
    allMembers: members,
    categories,
    unread,
    setUnread,
    refreshProfile,
    refreshMembers,
    refreshCategories,
    refreshUnread,
    recovering,
    finishRecovery: () => setRecovering(false),
    signOut: () => supabase.auth.signOut(),
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
