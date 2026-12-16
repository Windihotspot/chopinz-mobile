import h0 from "../_handlers/auth-me.ts"
import h1 from "../_handlers/auth-register.ts"
import { route } from "../_shared/domainRouter.ts"
Deno.serve(route("cz-auth", {
  "auth-me": h0,
  "auth-register": h1
}))
