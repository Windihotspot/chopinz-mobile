import h0 from "../_handlers/customer-refunds.ts"
import h1 from "../_handlers/finance-admin.ts"
import h2 from "../_handlers/finance-paystack-payout.ts"
import h3 from "../_handlers/finance-settings.ts"
import h4 from "../_handlers/refund-request.ts"
import h5 from "../_handlers/seller-ledger.ts"
import h6 from "../_handlers/seller-payouts.ts"
import h7 from "../_handlers/seller-refunds.ts"
import h8 from "../_handlers/seller-wallet.ts"
import { route } from "../_shared/domainRouter.ts"
Deno.serve(route("cz-finance", {
  "customer-refunds": h0,
  "finance-admin": h1,
  "finance-paystack-payout": h2,
  "finance-settings": h3,
  "refund-request": h4,
  "seller-ledger": h5,
  "seller-payouts": h6,
  "seller-refunds": h7,
  "seller-wallet": h8
}))
