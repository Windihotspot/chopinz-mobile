import h0 from "../_handlers/addresses.ts"
import h1 from "../_handlers/customer-addresses.ts"
import h2 from "../_handlers/customer-favourite-stores.ts"
import h3 from "../_handlers/customer-notifications.ts"
import h4 from "../_handlers/customer-profile.ts"
import h5 from "../_handlers/customer-recently-viewed.ts"
import h6 from "../_handlers/customer-wishlist.ts"
import h7 from "../_handlers/notifications.ts"
import h8 from "../_handlers/wishlist.ts"
import { route } from "../_shared/domainRouter.ts"
Deno.serve(route("cz-customers", {
  "addresses": h0,
  "customer-addresses": h1,
  "customer-favourite-stores": h2,
  "customer-notifications": h3,
  "customer-profile": h4,
  "customer-recently-viewed": h5,
  "customer-wishlist": h6,
  "notifications": h7,
  "wishlist": h8
}))
