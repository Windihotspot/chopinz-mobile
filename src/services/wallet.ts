
import { get, post, patch } from '@/services/marketplace'

export const wallet = {
  balance: () =>
    get('cz-wallet/balance'),

  transactions: (page = 1) =>
    get('cz-wallet/transactions', { page }),

  fund: (amount_kobo: number, provider: string) =>
    post('cz-wallet/fund', {
      amount_kobo,
      provider
    }),

  verify: (reference: string, transaction_id?: string) =>
    post('cz-wallet/verify-funding', {
      reference,
      transaction_id
    }),

  pay: (order_id: string) =>
    post('cz-wallet/pay-order', {
      order_id
    }),

  admin: (path: string, page = 1) =>
    get(`cz-wallet/admin/${path}`, { page }),

  settings: (body: unknown) =>
    patch('cz-wallet/admin/settings', body)
}
