import h0 from "../_handlers/business-bank-accounts.ts"
import h1 from "../_handlers/business-categories.ts"
import h2 from "../_handlers/business-onboard.ts"
import h3 from "../_handlers/business-settings.ts"
import h4 from "../_handlers/business-verification.ts"
import h5 from "../_handlers/businesses.ts"
import h6 from "../_handlers/seller-businesses.ts"
import h7 from "../_handlers/seller-locations.ts"
import { route } from "../_shared/domainRouter.ts"
Deno.serve(route("cz-businesses", {
  "business-bank-accounts": h0,
  "business-categories": h1,
  "business-onboard": h2,
  "business-settings": h3,
  "business-verification": h4,
  "businesses": h5,
  "seller-businesses": h6,
  "seller-locations": h7
}))
