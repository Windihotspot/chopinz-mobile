import h0 from "../_handlers/categories.ts"
import h1 from "../_handlers/products.ts"
import h2 from "../_handlers/seller-categories.ts"
import h3 from "../_handlers/seller-collection-products.ts"
import h4 from "../_handlers/seller-collections.ts"
import h5 from "../_handlers/seller-modifier-options.ts"
import h6 from "../_handlers/seller-modifiers.ts"
import h7 from "../_handlers/seller-option-values.ts"
import h8 from "../_handlers/seller-price-tiers.ts"
import h9 from "../_handlers/seller-product-availability.ts"
import h10 from "../_handlers/seller-product-media.ts"
import h11 from "../_handlers/seller-product-modifiers.ts"
import h12 from "../_handlers/seller-product-options.ts"
import h13 from "../_handlers/seller-product-variants.ts"
import h14 from "../_handlers/seller-products.ts"
import h15 from "../_handlers/seller-variants.ts"
import { route } from "../_shared/domainRouter.ts"
Deno.serve(route("cz-catalogue", {
  "categories": h0,
  "products": h1,
  "seller-categories": h2,
  "seller-collection-products": h3,
  "seller-collections": h4,
  "seller-modifier-options": h5,
  "seller-modifiers": h6,
  "seller-option-values": h7,
  "seller-price-tiers": h8,
  "seller-product-availability": h9,
  "seller-product-media": h10,
  "seller-product-modifiers": h11,
  "seller-product-options": h12,
  "seller-product-variants": h13,
  "seller-products": h14,
  "seller-variants": h15
}))
