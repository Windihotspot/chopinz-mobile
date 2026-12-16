
import { handle, reply, readJson, HttpError, email, text, requireMethod } from '../_shared/https.ts'
import { getAdminClient } from '../_shared/supabaseAdmin.ts'

export default (handle(async (req, cors) => {
  requireMethod(req, 'POST')

  const body = await readJson(req)

  const fullName = text(body.full_name, 150)
  const userEmail = email(body.email)
  const password = body.password
  const phone = text(body.phone, 30)

  if (!fullName) {
    throw new HttpError(400, 'Full name is required')
  }

  if (typeof password !== 'string' || password.length < 8) {
    throw new HttpError(
      400,
      'Password must contain at least 8 characters'
    )
  }

  const supabase = getAdminClient()

  const { data, error } = await supabase.auth.admin.createUser({
    email: userEmail,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: fullName,
      ...(phone ? { phone } : {})
    }
  })

  if (error) {
    if (
      error.code === 'email_exists' ||
      error.code === 'user_already_exists'
    ) {
      throw new HttpError(409, 'Email already registered')
    }

    console.error('Registration failed:', error)
    throw new HttpError(400, 'Unable to register account')
  }

  if (!data.user) {
    throw new HttpError(500, 'Account creation failed')
  }

  return reply(cors, {
    success: true,
    message: 'Account created successfully',
    user: {
      id: data.user.id,
      email: data.user.email,
      full_name: fullName,
      email_verified: Boolean(data.user.email_confirmed_at),
      created_at: data.user.created_at
    }
  }, 201)
}))
