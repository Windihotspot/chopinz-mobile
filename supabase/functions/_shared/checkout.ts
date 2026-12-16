import { handle, reply, readJson, HttpError, requireMethod, text } from './https.ts'
import { getAdminClient, requireUser, requireRole } from './supabaseAdmin.ts'
import { uuid } from './sellerAuth.ts'
const env = (k: string) => {
  const v = Deno.env.get(k)
  if (!v) throw new HttpError(503, 'Payment configuration unavailable')
  return v
}
function checked<T>(r: { data: T; error: any }): T {
  if (r.error) {
    console.error('checkout db', r.error.code, r.error.message)
    throw new HttpError(
      r.error.code === 'P0001' ? 409 : 500,
      r.error.code === 'P0001' ? r.error.message : 'Database operation failed'
    )
  }
  return r.data
}
const gateway = (v: unknown) => {
  if (v !== 'paystack' && v !== 'flutterwave') throw new HttpError(400, 'Unsupported gateway')
  return v
}
const secret = (p: string) =>
  env(p === 'paystack' ? 'PAYSTACK_SECRET_KEY' : 'FLUTTERWAVE_SECRET_KEY')
async function request(p: string, path: string, body?: unknown) {
  const r = await fetch(
    (p === 'paystack' ? 'https://api.paystack.co' : 'https://api.flutterwave.com/v3') + path,
    {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${secret(p)}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000)
    }
  )
  const j = await r.json()
  if (!r.ok || !(j.status === true || j.status === 'success'))
    throw new HttpError(502, 'Gateway request unsuccessful; reconcile before retrying')
  return j.data
}
function equal(a: string, b: string) {
  let x = a.length ^ b.length
  for (let i = 0; i < Math.max(a.length, b.length); i++)
    x |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0)
  return x === 0
}
async function hmac(key: string, raw: string, algorithm: string) {
  const k = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(key),
    { name: 'HMAC', hash: algorithm },
    false,
    ['sign']
  )
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(raw)))
}
export async function verify(p: string, ref: string, id?: string) {
  const d = await request(
    p,
    p === 'paystack'
      ? `/transaction/verify/${encodeURIComponent(ref)}`
      : id
        ? `/transactions/${encodeURIComponent(id)}/verify`
        : `/transactions/verify_by_reference?tx_ref=${encodeURIComponent(ref)}`
  )
  if ((p === 'paystack' ? d.reference : d.tx_ref) !== ref)
    throw new HttpError(409, 'Gateway reference mismatch')
  if (d.status !== (p === 'paystack' ? 'success' : 'successful'))
    return { status: 'pending_or_failed' }
  const amount = p === 'paystack' ? Number(d.amount) : Math.round(Number(d.amount) * 100)
  if (!Number.isSafeInteger(amount) || amount <= 0 || !d.id)
    throw new HttpError(502, 'Invalid gateway response')
  return checked(
    await getAdminClient().rpc(
      ref.startsWith('CZW-') ? 'wallet_credit_funding' : 'checkout_settle',
      {
        p_provider: p,
        p_reference: ref,
        p_gateway_id: String(d.id),
        p_amount: amount,
        p_currency: d.currency
      }
    )
  )
}
export function checkout(endpoint: string) {
  return handle(async (req, cors) => {
    const db = getAdminClient()
    const url = new URL(req.url)
    const q = (k: string) => url.searchParams.get(k)
    let data: any
    if (endpoint === 'payment-webhook-paystack' || endpoint === 'payment-webhook-flutterwave') {
      requireMethod(req, 'POST')
      const raw = await req.text()
      if (raw.length > 250000) throw new HttpError(413, 'Payload too large')
      const p = endpoint.endsWith('paystack') ? 'paystack' : 'flutterwave'
      if (p === 'paystack') {
        const sig = Array.from(await hmac(secret(p), raw, 'SHA-512'), (x) =>
          x.toString(16).padStart(2, '0')
        ).join('')
        if (!equal(sig, req.headers.get('x-paystack-signature') || ''))
          throw new HttpError(401, 'Invalid signature')
      } else {
        const key = env('FLUTTERWAVE_WEBHOOK_SECRET')
        const sig = btoa(String.fromCharCode(...(await hmac(key, raw, 'SHA-256'))))
        const modern = req.headers.get('flutterwave-signature')
        if (!(modern ? equal(sig, modern) : equal(key, req.headers.get('verif-hash') || '')))
          throw new HttpError(401, 'Invalid signature')
      }
      const event = JSON.parse(raw)
      const d = event.data ?? {}
      if (
        (p === 'paystack' && event.event === 'charge.success') ||
        (p === 'flutterwave' && ['charge.completed', 'charge.success'].includes(event.event))
      ) {
        const ref = String(p === 'paystack' ? d.reference : d.tx_ref)
        const known = checked(
          await db
            .from('payment_transactions')
            .select('id')
            .eq('provider', p)
            .eq('provider_reference', ref)
            .maybeSingle()
        )
        const funding =
          ref.startsWith('CZW-') &&
          checked(
            await db
              .from('wallet_funding_requests')
              .select('reference')
              .eq('provider', p)
              .eq('reference', ref)
              .maybeSingle()
          )
        if (known || funding) await verify(p, ref, d.id ? String(d.id) : undefined)
      }
      return reply(cors, { received: true })
    }
    if (endpoint === 'payment-providers') {
      requireMethod(req, 'GET')
      return reply(cors, {
        items: checked(
          await db
            .from('payment_providers')
            .select('code,name,priority')
            .eq('enabled', true)
            .in('code', ['paystack', 'flutterwave', 'wallet'])
            .order('priority')
        )
      })
    }
    if (endpoint === 'checkout-maintenance') {
      requireMethod(req, 'POST')
      if (!equal(env('CHECKOUT_JOB_SECRET'), req.headers.get('x-job-secret') || ''))
        throw new HttpError(401, 'Unauthorized')
      return reply(cors, { expired: checked(await db.rpc('checkout_expire')) })
    }
    if (endpoint === 'payment-admin') {
      const { db: admin } = await requireRole(req, ['admin'])
      requireMethod(req, 'GET', 'PATCH')
      if (req.method === 'GET')
        return reply(cors, {
          exceptions: checked(
            await admin
              .from('payment_exceptions')
              .select('*')
              .order('created_at', { ascending: false })
              .limit(100)
          )
        })
      const b = await readJson(req)
      if (typeof b.enabled !== 'boolean') throw new HttpError(400, 'enabled required')
      const p = gateway(b.provider)
      if (b.enabled) secret(p)
      return reply(
        cors,
        checked(
          await admin
            .from('payment_providers')
            .update({ enabled: b.enabled })
            .eq('code', p)
            .select('code,enabled')
            .single()
        )
      )
    }
    const { user } = await requireUser(req)
    const uid = user.id
    const b = req.method === 'GET' ? {} : await readJson(req)
    const order = async (id: unknown) => {
      const o = checked(
        await db
          .from('orders')
          .select('*')
          .eq('id', uuid(id))
          .eq('user_id', uid)
          .eq('checkout', true)
          .maybeSingle()
      )
      if (!o) throw new HttpError(404, 'Order not found')
      return o
    }
    switch (endpoint) {
      case 'checkout-preview':
      case 'checkout-create': {
        requireMethod(req, 'POST')
        const commit = endpoint === 'checkout-create'
        if (
          commit &&
          (!Number.isSafeInteger(b.expected_total_kobo) || Number(b.expected_total_kobo) <= 0)
        )
          throw new HttpError(400, 'Expected total required')
        data = checked(
          await db.rpc('checkout_checkout', {
            p_user: uid,
            p_key: commit ? text(b.idempotency_key, 100) : 'preview-only',
            p_fulfillment: b.fulfillment,
            p_commit: commit,
            p_expected: commit ? b.expected_total_kobo : null
          })
        )
        break
      }
      case 'checkout-cancel':
        requireMethod(req, 'POST')
        await order(b.order_id)
        data = {
          cancelled: checked(
            await db.rpc('checkout_close', { p_order: uuid(b.order_id), p_user: uid })
          )
        }
        break
      case 'checkout-orders':
        requireMethod(req, 'GET')
        if (q('id')) {
          const o = await order(q('id'))
          data = {
            order: o,
            seller_orders: checked(
              await db
                .from('seller_orders')
                .select(
                  'id,business_id,location_id,status,fulfillment_method,subtotal_kobo,delivery_kobo,order_items(*)'
                )
                .eq('order_id', o.id)
            ),
            payment: checked(
              await db
                .from('payments')
                .select('status,provider,amount_kobo')
                .eq('order_id', o.id)
                .maybeSingle()
            )
          }
        } else
          data = {
            items: checked(
              await db
                .from('orders')
                .select('id,reference,status,total_kobo,currency,created_at,expires_at')
                .eq('user_id', uid)
                .eq('checkout', true)
                .order('created_at', { ascending: false })
                .limit(100)
            )
          }
        break
      case 'payment-initialize': {
        requireMethod(req, 'POST')
        const o = await order(b.order_id)
        const p = gateway(b.provider)
        secret(p)
        const callback = env('PAYMENT_RETURN_URL')
        if (!callback.startsWith('https://'))
          throw new HttpError(503, 'Invalid callback configuration')
        if (!user.email) throw new HttpError(400, 'Email required')
        const t = checked(
          await db.rpc('checkout_attempt', { p_user: uid, p_order: o.id, p_provider: p })
        )
        if (t.reused) {
          data = t
          break
        }
        try {
          const d = await request(
            p,
            p === 'paystack' ? '/transaction/initialize' : '/payments',
            p === 'paystack'
              ? {
                  email: user.email,
                  amount: o.total_kobo,
                  currency: 'NGN',
                  reference: t.reference,
                  callback_url: callback
                }
              : {
                  tx_ref: t.reference,
                  amount: Number(o.total_kobo) / 100,
                  currency: 'NGN',
                  redirect_url: callback,
                  customer: { email: user.email }
                }
          )
          const link = p === 'paystack' ? d.authorization_url : d.link
          if (typeof link !== 'string' || !link.startsWith('https://'))
            throw new Error('Invalid checkout URL')
          checked(
            await db
              .from('payment_transactions')
              .update({ checkout_url: link, status: 'ready' })
              .eq('id', t.id)
              .is('verified_at', null)
          )
          data = { ...t, checkout_url: link, status: 'ready' }
        } catch (e) {
          await db
            .from('payment_transactions')
            .update({ status: 'unknown' })
            .eq('id', t.id)
            .is('verified_at', null)
          throw e
        }
        break
      }
      case 'payment-verify': {
        requireMethod(req, 'POST')
        const o = await order(b.order_id)
        const p = gateway(b.provider)
        const pay = checked(
          await db.from('payments').select('id').eq('order_id', o.id).maybeSingle()
        )
        if (!pay) throw new HttpError(404, 'Payment not found')
        const t = checked(
          await db
            .from('payment_transactions')
            .select('provider_reference')
            .eq('payment_id', pay.id)
            .eq('provider', p)
            .eq('provider_reference', text(b.reference, 100))
            .maybeSingle()
        )
        if (!t) throw new HttpError(404, 'Attempt not found')
        data = await verify(p, t.provider_reference)
        break
      }
      case 'checkout-delivery-quotes': {
        requireMethod(req, 'GET')
        data = {
          items: checked(
            await db
              .from('delivery_quotes')
              .select('id,location_id,address_id,amount_kobo,expires_at,provider_id')
              .eq('customer_id', uid)
              .eq('location_id', uuid(q('location_id')))
              .eq('address_id', uuid(q('address_id')))
              .gt('expires_at', new Date().toISOString())
          )
        }
        break
      }
      default:
        throw new HttpError(404, 'Unknown endpoint')
    }
    return reply(cors, data)
  })
}
