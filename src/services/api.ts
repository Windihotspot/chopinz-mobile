
import axios from 'axios'
import type {
  AxiosInstance,
  AxiosRequestConfig,
  AxiosResponse,
  InternalAxiosRequestConfig
} from 'axios'
import { supabase } from '@/services/supabase'

const domainMap: Record<string,string> = {
  "addresses": "cz-customers",
  "admin": "cz-administration",
  "auth-me": "cz-auth",
  "auth-register": "cz-auth",
  "business-bank-accounts": "cz-businesses",
  "business-categories": "cz-businesses",
  "business-onboard": "cz-businesses",
  "business-settings": "cz-businesses",
  "business-verification": "cz-businesses",
  "businesses": "cz-businesses",
  "cart": "cz-cart",
  "categories": "cz-catalogue",
  "checkout": "cz-checkout",
  "checkout-cancel": "cz-checkout",
  "checkout-create": "cz-checkout",
  "checkout-delivery-quotes": "cz-checkout",
  "checkout-orders": "cz-checkout",
  "checkout-preview": "cz-checkout",
  "coupon-validate": "cz-marketing",
  "customer-addresses": "cz-customers",
  "customer-cart": "cz-cart",
  "customer-cart-merge": "cz-cart",
  "customer-cart-validate": "cz-cart",
  "customer-favourite-stores": "cz-customers",
  "customer-loyalty": "cz-marketing",
  "customer-marketing-preferences": "cz-marketing",
  "customer-notifications": "cz-customers",
  "customer-profile": "cz-customers",
  "customer-recently-viewed": "cz-customers",
  "customer-refunds": "cz-finance",
  "customer-reviews": "cz-marketing",
  "customer-wishlist": "cz-customers",
  "delivery-admin": "cz-delivery",
  "delivery-dispatch": "cz-delivery",
  "delivery-quote-request": "cz-delivery",
  "finance-admin": "cz-finance",
  "finance-paystack-payout": "cz-finance",
  "finance-settings": "cz-finance",
  "fulfilment-report": "cz-orders",
  "marketing-admin": "cz-marketing",
  "marketplace-categories": "cz-marketplace",
  "marketplace-collections": "cz-marketplace",
  "marketplace-home": "cz-marketplace",
  "marketplace-nearby": "cz-marketplace",
  "marketplace-product": "cz-marketplace",
  "marketplace-products": "cz-marketplace",
  "marketplace-promotions": "cz-marketplace",
  "marketplace-reviews": "cz-marketplace",
  "marketplace-search": "cz-marketplace",
  "marketplace-store": "cz-marketplace",
  "marketplace-stores": "cz-marketplace",
  "notifications": "cz-customers",
  "order-tracking": "cz-orders",
  "orders": "cz-orders",
  "payment-admin": "cz-payments",
  "payment-initialize": "cz-payments",
  "payment-providers": "cz-payments",
  "payment-verify": "cz-payments",
  "payments-initialize": "cz-payments",
  "payments-verify": "cz-payments",
  "pickup-code": "cz-orders",
  "products": "cz-catalogue",
  "refund-request": "cz-finance",
  "reviews": "cz-marketing",
  "seller-businesses": "cz-businesses",
  "seller-categories": "cz-catalogue",
  "seller-collection-products": "cz-catalogue",
  "seller-collections": "cz-catalogue",
  "seller-flash-sales": "cz-marketing",
  "seller-inventory": "cz-inventory",
  "seller-inventory-alerts": "cz-inventory",
  "seller-inventory-movements": "cz-inventory",
  "seller-inventory-transfers": "cz-inventory",
  "seller-ledger": "cz-finance",
  "seller-locations": "cz-businesses",
  "seller-marketing-analytics": "cz-marketing",
  "seller-modifier-options": "cz-catalogue",
  "seller-modifiers": "cz-catalogue",
  "seller-option-values": "cz-catalogue",
  "seller-order-status": "cz-orders",
  "seller-orders": "cz-orders",
  "seller-payouts": "cz-finance",
  "seller-price-tiers": "cz-catalogue",
  "seller-product-availability": "cz-catalogue",
  "seller-product-media": "cz-catalogue",
  "seller-product-modifiers": "cz-catalogue",
  "seller-product-options": "cz-catalogue",
  "seller-product-variants": "cz-catalogue",
  "seller-products": "cz-catalogue",
  "seller-promotions": "cz-marketing",
  "seller-refunds": "cz-finance",
  "seller-reviews": "cz-marketing",
  "seller-variants": "cz-catalogue",
  "seller-wallet": "cz-finance",
  "support": "cz-support",
  "wishlist": "cz-customers"
}

const API_BASE_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`

const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000,
  headers: {
    'Content-Type': 'application/json'
  }
})

/* ---------------- LOGGING HELPERS ---------------- */

const logRequest = (config: InternalAxiosRequestConfig) => {

}

const logResponse = (response: AxiosResponse) => {

  console.log('Response Data:', response.data)
}

const logError = (error: unknown) => {
  if (axios.isAxiosError(error)) {

    console.log('Response Data:', error.response?.data ?? null)

  } else {
    console.log('❌ Unexpected API Error:', error)
  }
}

// Share concurrent session reads and briefly back off after rate limiting.
let sessionRequest: ReturnType<typeof supabase.auth.getSession> | undefined
let blockedUntil = 0
function readSession() {
  if (Date.now() < blockedUntil) return Promise.reject(new Error('Authentication temporarily rate limited. Try again shortly.'))
  if (!sessionRequest) {
    sessionRequest = supabase.auth.getSession().then(result => {
      if (result.error?.status === 429) blockedUntil = Date.now() + 60_000
      return result
    }).finally(() => { sessionRequest = undefined })
  }
  return sessionRequest
}

/* ---------------- REQUEST INTERCEPTOR ---------------- */

apiClient.interceptors.request.use(
  async (config) => {
    if (config.url && !/^(?:[a-z]+:|\/\/)/i.test(config.url)) {
      const match = config.url.match(/^\/?([^/?#]+)(.*)$/)
      if (match && Object.prototype.hasOwnProperty.call(domainMap, match[1])) {
        config.url = '/' + domainMap[match[1]] + '/' + match[1] + match[2]
      }
    }
    const { data, error } = await readSession()
    if (error) throw error
    const token = data.session?.access_token
    if (token) config.headers.set('Authorization', `Bearer ${token}`)

    logRequest(config)

    return config
  },
  (error: unknown) => {
    logError(error)
    return Promise.reject(error)
  }
)

/* ---------------- RESPONSE INTERCEPTOR ---------------- */

apiClient.interceptors.response.use(
  (response: AxiosResponse) => {
    logResponse(response)
    return response
  },
  async (error: unknown) => {
    logError(error)

    // A single endpoint rejection is not proof that the session is invalid.
    // Do not sign out globally or retry payment mutations automatically.
    return Promise.reject(error)
  }
)

/* ---------------- API METHODS ---------------- */

const ApiService = {
  get<T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T> {
    return apiClient.get<T>(url, config).then((res) => res.data)
  },

  post<T = unknown>(
    url: string,
    data?: unknown,
    config?: AxiosRequestConfig
  ): Promise<T> {
    return apiClient.post<T>(url, data, config).then((res) => res.data)
  },

  put<T = unknown>(
    url: string,
    data?: unknown,
    config?: AxiosRequestConfig
  ): Promise<T> {
    return apiClient.put<T>(url, data, config).then((res) => res.data)
  },

  patch<T = unknown>(
    url: string,
    data?: unknown,
    config?: AxiosRequestConfig
  ): Promise<T> {
    return apiClient.patch<T>(url, data, config).then((res) => res.data)
  },

  delete<T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T> {
    return apiClient.delete<T>(url, config).then((res) => res.data)
  },

  upload<T = unknown>(url: string, payload: FormData): Promise<T> {
    return apiClient
      .post<T>(url, payload, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      .then((res) => res.data)
  }
}

export default ApiService
