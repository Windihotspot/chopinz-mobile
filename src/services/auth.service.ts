
import ApiService from '@/services/api'
import { supabase } from '@/services/supabase'

export interface RegisterPayload {
  full_name: string
  email: string
  password: string
  phone?: string
}

export interface RegisterResponse {
  success: boolean
  message: string
  user: {
    id: string
    email: string
    full_name: string
    email_verified: boolean
    created_at: string
  }
}

export interface LoginPayload {
  email: string
  password: string
}

export const AuthService = {
  async register(payload: RegisterPayload) {
    return ApiService.post<RegisterResponse>(
      '/auth-register',
      payload,
      {
        headers: {
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY
        }
      }
    )
  },

  async login(payload: LoginPayload) {
    const { data, error } =
      await supabase.auth.signInWithPassword({
        email: payload.email,
        password: payload.password
      })

    if (error) throw error

    return data
  },

  async logout() {
    const { error } = await supabase.auth.signOut()

    if (error) throw error
  },

  async getSession() {
    const { data, error } =
      await supabase.auth.getSession()

    if (error) throw error

    return data.session
  },

  async getUser() {
    const { data, error } =
      await supabase.auth.getUser()

    if (error) throw error

    return data.user
  }
}

export default AuthService
