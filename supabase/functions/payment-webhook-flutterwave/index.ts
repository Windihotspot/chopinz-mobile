import {checkout} from '../_shared/checkout.ts'
Deno.serve(checkout('payment-webhook-flutterwave'))
