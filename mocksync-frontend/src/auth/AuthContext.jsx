import { useCallback, useEffect, useMemo, useState } from 'react'
import api from '../api/client'
import { AuthContext } from './authContext'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(() => localStorage.getItem('mocksync_token'))
  const [isLoading, setIsLoading] = useState(Boolean(token))

  const loadProfile = useCallback(async () => {
    const response = await api.get('/users/me')
    setUser(response.data)
    return response.data
  }, [])

  useEffect(() => {
    if (!localStorage.getItem('mocksync_token')) {
      return
    }

    const timer = window.setTimeout(() => {
      loadProfile()
        .catch(() => {
          localStorage.removeItem('mocksync_token')
          setToken(null)
          setUser(null)
        })
        .finally(() => setIsLoading(false))
    }, 0)
    return () => window.clearTimeout(timer)
  }, [loadProfile])

  const signIn = useCallback(async (email, password) => {
    const body = new URLSearchParams({ username: email, password })
    const response = await api.post('/auth/login', body, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    })
    if (!response.data?.access_token) {
      throw new Error('The server did not return an access token.')
    }
    localStorage.setItem('mocksync_token', response.data.access_token)
    setToken(response.data.access_token)
    try {
      await loadProfile()
    } catch (error) {
      localStorage.removeItem('mocksync_token')
      setToken(null)
      setUser(null)
      throw error
    }
  }, [loadProfile])

  const signUp = useCallback(async (payload) => {
    await api.post('/auth/signup', payload)
    await signIn(payload.email, payload.password)
  }, [signIn])

  const signOut = useCallback(() => {
    localStorage.removeItem('mocksync_token')
    setToken(null)
    setUser(null)
  }, [])

  const value = useMemo(() => ({
    user,
    isLoading,
    isAuthenticated: Boolean(user && token),
    signIn,
    signUp,
    signOut,
  }), [user, token, isLoading, signIn, signUp, signOut])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
