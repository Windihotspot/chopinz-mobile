import h0 from "../_handlers/marketplace-categories.ts"
import h1 from "../_handlers/marketplace-collections.ts"
import h2 from "../_handlers/marketplace-home.ts"
import h3 from "../_handlers/marketplace-nearby.ts"
import h4 from "../_handlers/marketplace-product.ts"
import h5 from "../_handlers/marketplace-products.ts"
import h6 from "../_handlers/marketplace-promotions.ts"
import h7 from "../_handlers/marketplace-reviews.ts"
import h8 from "../_handlers/marketplace-search.ts"
import h9 from "../_handlers/marketplace-store.ts"
import h10 from "../_handlers/marketplace-stores.ts"
import { route } from "../_shared/domainRouter.ts"
Deno.serve(route("cz-marketplace", {
  "marketplace-categories": h0,
  "marketplace-collections": h1,
  "marketplace-home": h2,
  "marketplace-nearby": h3,
  "marketplace-product": h4,
  "marketplace-products": h5,
  "marketplace-promotions": h6,
  "marketplace-reviews": h7,
  "marketplace-search": h8,
  "marketplace-store": h9,
  "marketplace-stores": h10
}))
