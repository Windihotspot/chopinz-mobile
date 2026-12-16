const allowedOrigins = (
  Deno.env.get('ALLOWED_ORIGINS') ||
  'http://localhost:3001,http://localhost:3002,http://127.0.0.1:3001,https://chopinz.vercel.app'
)
  .split(',')
  .map((x) => x.trim())
export function getCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') || ''
  return {
    'Access-Control-Allow-Origin': allowedOrigins.includes(origin) ? origin : 'null',
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, x-idempotency-key',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Credentials': 'true',
    Vary: 'Origin'
  }
}
