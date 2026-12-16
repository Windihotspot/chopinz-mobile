import h0 from "../_handlers/delivery-admin.ts"
import h1 from "../_handlers/delivery-dispatch.ts"
import h2 from "../_handlers/delivery-quote-request.ts"
import { route } from "../_shared/domainRouter.ts"
Deno.serve(route("cz-delivery", {
  "delivery-admin": h0,
  "delivery-dispatch": h1,
  "delivery-quote-request": h2
}))
