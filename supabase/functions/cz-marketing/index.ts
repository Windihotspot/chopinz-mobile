import h0 from "../_handlers/coupon-validate.ts"
import h1 from "../_handlers/customer-loyalty.ts"
import h2 from "../_handlers/customer-marketing-preferences.ts"
import h3 from "../_handlers/customer-reviews.ts"
import h4 from "../_handlers/marketing-admin.ts"
import h5 from "../_handlers/reviews.ts"
import h6 from "../_handlers/seller-flash-sales.ts"
import h7 from "../_handlers/seller-marketing-analytics.ts"
import h8 from "../_handlers/seller-promotions.ts"
import h9 from "../_handlers/seller-reviews.ts"
import { route } from "../_shared/domainRouter.ts"
Deno.serve(route("cz-marketing", {
  "coupon-validate": h0,
  "customer-loyalty": h1,
  "customer-marketing-preferences": h2,
  "customer-reviews": h3,
  "marketing-admin": h4,
  "reviews": h5,
  "seller-flash-sales": h6,
  "seller-marketing-analytics": h7,
  "seller-promotions": h8,
  "seller-reviews": h9
}))
