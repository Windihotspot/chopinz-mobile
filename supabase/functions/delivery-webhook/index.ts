import { fulfilment } from '../_shared/fulfilment.ts'
Deno.serve(fulfilment('delivery-webhook'))
