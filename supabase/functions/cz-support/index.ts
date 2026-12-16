import h0 from "../_handlers/support.ts"
import { route } from "../_shared/domainRouter.ts"
Deno.serve(route("cz-support", {
  "support": h0
}))
