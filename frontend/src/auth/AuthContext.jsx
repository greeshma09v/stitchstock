import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { getToken, onUnauthorized, setToken } from '../api/client'
import { stitchstockApi } from '../api/stitchstockApi'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState(getToken() ? 'checking' : 'signed-out')
  const [notice, setNotice] = useState('')
  const [checkSeq, setCheckSeq] = useState(0)

  const logout = useCallback((message = '') => {
    setToken(null)
    setUser(null)
    setStatus('signed-out')
    setNotice(message)
  }, [])

  useEffect(() => {
    onUnauthorized(() => logout('Your session has ended. Please sign in again.'))
    return () => onUnauthorized(null)
  }, [logout])

  useEffect(() => {
    if (!getToken()) return
    let cancelled = false
    stitchstockApi
      .getMe()
      .then((me) => {
        if (cancelled) return
        setUser(me)
        setStatus('signed-in')
      })
      .catch((err) => {
        if (cancelled) return
        if (err.status === 401) {
          logout()
        } else {
          // Backend unreachable: keep the token and let the user retry.
          setStatus('offline')
        }
      })
    return () => {
      cancelled = true
    }
  }, [logout, checkSeq])

  const login = useCallback(async (username, password) => {
    const res = await stitchstockApi.login(username, password)
    setToken(res.access_token)
    setUser(res.user)
    setNotice('')
    setStatus('signed-in')
    return res.user
  }, [])

  const changePassword = useCallback(async (currentPassword, newPassword) => {
    const res = await stitchstockApi.changePassword(currentPassword, newPassword)
    setToken(res.access_token)
    setUser(res.user)
  }, [])

  const retry = useCallback(() => {
    setStatus('checking')
    setCheckSeq((n) => n + 1)
  }, [])

  const value = useMemo(
    () => ({
      user,
      status,
      notice,
      isOwner: user?.role === 'owner',
      login,
      logout,
      changePassword,
      retry,
    }),
    [user, status, notice, login, logout, changePassword, retry],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
