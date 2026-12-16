import h0 from "../_handlers/payment-admin.ts"
import h1 from "../_handlers/payment-initialize.ts"
import h2 from "../_handlers/payment-providers.ts"
import h3 from "../_handlers/payment-verify.ts"
import h4 from "../_handlers/payments-initialize.ts"
import h5 from "../_handlers/payments-verify.ts"
import { route } from "../_shared/domainRouter.ts"
Deno.serve(route("cz-payments", {
  "payment-admin": h0,
  "payment-initialize": h1,
  "payment-providers": h2,
  "payment-verify": h3,
  "payments-initialize": h4,
  "payments-verify": h5
}))
