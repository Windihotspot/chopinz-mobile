import h0 from "../_handlers/fulfilment-report.ts"
import h1 from "../_handlers/order-tracking.ts"
import h2 from "../_handlers/orders.ts"
import h3 from "../_handlers/pickup-code.ts"
import h4 from "../_handlers/seller-order-status.ts"
import h5 from "../_handlers/seller-orders.ts"
import { route } from "../_shared/domainRouter.ts"
Deno.serve(route("cz-orders", {
  "fulfilment-report": h0,
  "order-tracking": h1,
  "orders": h2,
  "pickup-code": h3,
  "seller-order-status": h4,
  "seller-orders": h5
}))
