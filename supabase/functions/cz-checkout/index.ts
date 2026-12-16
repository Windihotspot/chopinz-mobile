import h0 from "../_handlers/checkout.ts"
import h1 from "../_handlers/checkout-cancel.ts"
import h2 from "../_handlers/checkout-create.ts"
import h3 from "../_handlers/checkout-delivery-quotes.ts"
import h4 from "../_handlers/checkout-orders.ts"
import h5 from "../_handlers/checkout-preview.ts"
import { route } from "../_shared/domainRouter.ts"
Deno.serve(route("cz-checkout", {
  "checkout": h0,
  "checkout-cancel": h1,
  "checkout-create": h2,
  "checkout-delivery-quotes": h3,
  "checkout-orders": h4,
  "checkout-preview": h5
}))
