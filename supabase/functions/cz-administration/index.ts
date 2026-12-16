import administration from "../_shared/administration.ts"
import h0 from "../_handlers/admin.ts"
import { route } from "../_shared/domainRouter.ts"
Deno.serve(route("cz-administration", {
  "admin": h0,
  "platform": administration
}))
