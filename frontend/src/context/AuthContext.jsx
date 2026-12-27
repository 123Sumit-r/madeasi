import { useCallback, useEffect, useState } from 'react'
import { AuthContext } from './useAuth'
import { accounts } from '../account/policy'
import { beta } from '../beta/config'
import { startLive } from '../services/live'
import {
  clearStoredToken,
  getStoredToken,
  isJwtExpired,
  setUnauthorizedHandler,
  storeToken,
} from '../services/apiClient'
import {
  fetchCurrentUser,
  loginUser,
  registerUser,
} from '../services/authService'

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => {
    const existing = getStoredToken()
    if (!existing || isJwtExpired(existing)) {
      clearStoredToken()
      return null
    }
    return existing
  })
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(() => Boolean(token))

  const logout = useCallback(() => {
    clearStoredToken()
    setToken(null)
    setUser(null)
    setLoading(false)
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(logout)
    return () => setUnauthorizedHandler(null)
  }, [logout])

  const liveEnabled = accounts && !beta && ['PATIENT', 'DOCTOR', 'HOSPITAL_ADMIN', 'RECEPTIONIST', 'LAB_TECHNICIAN'].includes(user?.role)
    && !user?.emailVerificationRequired
  useEffect(() => {
    if (token && liveEnabled) return startLive(token, logout)
  }, [token, liveEnabled, logout])

  const refreshUser = useCallback(
    async (activeToken = token) => {
      if (!activeToken || isJwtExpired(activeToken)) {
        logout()
        return null
      }
      setLoading(true)
      try {
        const currentUser = await fetchCurrentUser(activeToken)
        setUser(currentUser)
        return currentUser
      } catch {
        logout()
        return null
      } finally {
        setLoading(false)
      }
    },
    [logout, token]
  )

  useEffect(() => {
    if (!token || user) {
      return undefined
    }
    let active = true
    // A temporary outage on reload must not be mistaken for a rejected session.
    // Keep protected screens unmounted until the identity check succeeds.
    let retry
    let failures=0
    const restore=async()=>{
      if (!active) return
      if (isJwtExpired(token)) return logout()
      try {
        const currentUser=await fetchCurrentUser(token)
        if (!active) return
        if (!currentUser?.id || isJwtExpired(token)) return logout()
        setUser(currentUser)
        setLoading(false)
      } catch (error) {
        if (!active) return
        if (accounts && !beta && (!error.status || error.status>=500) && failures<3) {
          retry=setTimeout(restore,[1000,3000,8000][failures++])
        } else logout()
      }
    }
    restore()
    return () => {
      active = false
      clearTimeout(retry)
    }
  }, [logout, token, user])

  const login = useCallback(async ({ identifier, password, newPassword }) => {
    const authResponse = await loginUser({ identifier, password, newPassword })
    storeToken(authResponse.accessToken)
    setToken(authResponse.accessToken)
    setUser(authResponse.user)
    return authResponse
  }, [])

  const register = useCallback(async (details) => {
    const authResponse = await registerUser(details)
    storeToken(authResponse.accessToken)
    setToken(authResponse.accessToken)
    setUser(authResponse.user)
    return authResponse
  }, [])

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        loading,
        isAuthenticated: Boolean(token && user),
        liveEnabled,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
