import h0 from "../_handlers/cart.ts"
import h1 from "../_handlers/customer-cart.ts"
import h2 from "../_handlers/customer-cart-merge.ts"
import h3 from "../_handlers/customer-cart-validate.ts"
import { route } from "../_shared/domainRouter.ts"
Deno.serve(route("cz-cart", {
  "cart": h0,
  "customer-cart": h1,
  "customer-cart-merge": h2,
  "customer-cart-validate": h3
}))
