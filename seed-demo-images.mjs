// Node 20+. Run locally, never in the browser. No dependencies.
import fs from 'node:fs/promises'
import path from 'node:path'
const root = 'demo-images'
const stores = {
  'demo-chophouse': {
    logo: 'ChopHouse Kitchen',
    cover: 'Nigerian restaurant food',
    'jollof-chicken': 'Jollof rice chicken',
    'fried-rice': 'Fried rice beef',
    shawarma: 'Chicken shawarma',
    plantain: 'Fried plantain',
    zobo: 'Hibiscus tea red drink'
  },
  'demo-freshmart': {
    logo: 'FreshMart Grocery',
    cover: 'Fresh vegetables grocery market',
    rice: 'Uncooked white rice',
    eggs: 'Chicken eggs carton',
    tomatoes: 'Fresh red tomatoes',
    milk: 'Milk carton',
    bananas: 'Banana bunch'
  },
  'demo-urban-essentials': {
    logo: 'Urban Essentials',
    cover: 'Household cleaning products',
    soap: 'Bar soap',
    detergent: 'Laundry detergent powder',
    tissue: 'Toilet paper rolls',
    dishwash: 'Dishwashing liquid bottle',
    bottle: 'Reusable water bottle'
  }
}
const mode = process.argv[2]
if (mode === 'prepare') {
  for (const [store, items] of Object.entries(stores)) {
    await fs.mkdir(path.join(root, store), { recursive: true })
    for (const [name, query] of Object.entries(items))
      console.log(`${store}/${name}.jpg — ${query}`)
  }
  console.log(
    'Place your chosen JPEG images at the listed paths. Use photos you own or have permission to use.'
  )
  process.exit(0)
}
if (mode !== 'upload') {
  console.log('Usage: node seed-demo-images.mjs prepare | upload')
  process.exit(1)
}
const url = (process.env.SUPABASE_URL || '').replace(/\/$/, '')
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url.startsWith('https://') || !key)
  throw Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY locally')
const headers = { apikey: key, Authorization: `Bearer ${key}` }
async function req(endpoint, opts = {}) {
  const r = await fetch(url + endpoint, { ...opts, headers: { ...headers, ...opts.headers } })
  if (!r.ok) throw Error(`${endpoint}: ${r.status} ${await r.text()}`)
  const t = await r.text()
  return t ? JSON.parse(t) : null
}
async function get(table, params) {
  return req('/rest/v1/' + table + '?' + new URLSearchParams(params))
}
const plan = []
for (const [slug, items] of Object.entries(stores)) {
  const b = await get('businesses', { select: 'id,slug,logo_path,cover_path', slug: 'eq.' + slug })
  if (b.length !== 1) throw Error('Missing store ' + slug)
  for (const name of Object.keys(items)) {
    const file = path.join(root, slug, name + '.jpg')
    const bytes = await fs.readFile(file)
    if (bytes[0] !== 255 || bytes[1] !== 216 || bytes.length > 5 * 1024 * 1024)
      throw Error('Expected JPEG under 5MB: ' + file)
    const business = b[0]
    const brand = ['logo', 'cover'].includes(name)
    let product
    if (!brand) {
      const p = await get('products', {
        select: 'id',
        business_id: 'eq.' + business.id,
        slug: 'eq.' + name
      })
      if (p.length !== 1) throw Error('Missing product ' + slug + '/' + name)
      product = p[0]
    }
    plan.push({
      business,
      product,
      name,
      bytes,
      bucket: brand ? 'business-media' : 'product-media',
      object: business.id + '/demo-seed/' + name + '.jpg'
    })
  }
}
// Upload every image before changing database references.
for (const x of plan) {
  await req('/storage/v1/object/' + x.bucket + '/' + x.object, {
    method: 'POST',
    headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'true' },
    body: x.bytes
  })
  console.log('Uploaded', x.object)
}
// Generate SQL for atomic linking, without resetting existing stock or orders.
const q = (s) => "'" + s.replaceAll("'", "''") + "'"
let sql = 'BEGIN;\n'
for (const x of plan) {
  if (!x.product) {
    sql += `UPDATE public.businesses SET ${x.name}_path=${q(x.object)} WHERE id=${q(x.business.id)} AND slug=${q(x.business.slug)};\n`
    continue
  }
  const id = q(x.product.id),
    obj = q(x.object)
  sql += `UPDATE public.product_images SET is_primary=false WHERE product_id=${id} AND is_primary;\nINSERT INTO public.product_images(product_id,storage_path,media_type,is_primary,sort_order) SELECT ${id},${obj},'image',true,0 WHERE NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id=${id} AND storage_path=${obj});\nUPDATE public.product_images SET is_primary=true,sort_order=0 WHERE id=(SELECT id FROM public.product_images WHERE product_id=${id} AND storage_path=${obj} ORDER BY id LIMIT 1);\n`
}
sql += 'COMMIT;\n'
await fs.writeFile('link-demo-images.sql', sql)
console.log('Run link-demo-images.sql in Supabase SQL Editor.')
