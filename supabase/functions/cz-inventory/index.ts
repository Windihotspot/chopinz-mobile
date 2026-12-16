import h0 from "../_handlers/seller-inventory.ts"
import h1 from "../_handlers/seller-inventory-alerts.ts"
import h2 from "../_handlers/seller-inventory-movements.ts"
import h3 from "../_handlers/seller-inventory-transfers.ts"
import { route } from "../_shared/domainRouter.ts"
Deno.serve(route("cz-inventory", {
  "seller-inventory": h0,
  "seller-inventory-alerts": h1,
  "seller-inventory-movements": h2,
  "seller-inventory-transfers": h3
}))
