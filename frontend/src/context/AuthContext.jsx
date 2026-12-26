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
    fetchCurrentUser(token)
      .then((currentUser) => {
        if (active) {
          setUser(currentUser)
          setLoading(false)
        }
      })
      .catch(() => {
        if (active) {
          logout()
        }
      })
    return () => {
      active = false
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
