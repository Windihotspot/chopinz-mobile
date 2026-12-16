import type { RouteRecordRaw } from 'vue-router'
import { fulfilmentCustomerRoutes } from './fulfilment'
import { financeCustomerRoutes } from './finance'
import { marketingCustomerRoutes } from './marketing'
export const phase3Routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: () => import('@/layouts/MarketplaceLayout.vue'),
    meta: { layout: 'marketplace' },
    children: [
      ...fulfilmentCustomerRoutes,
      {
        path: '',
        alias: '/home',
        name: 'home',
        component: () => import('@/pages/marketplace/Home.vue')
      },
      ...['stores', 'products', 'categories', 'search'].map((kind) => ({
        path: kind,
        name: 'marketplace-' + kind,
        meta: { kind },
        component: () => import('@/pages/marketplace/Browse.vue')
      })),
      {
        path: 'category/:slug',
        name: 'marketplace-category',
        meta: { kind: 'products' },
        component: () => import('@/pages/marketplace/Browse.vue')
      },
      { path: 'store', redirect: '/stores' },
      {
        path: 'store/:seller',
        name: 'store',
        component: () => import('@/pages/marketplace/Store.vue')
      },
      {
        path: 'store/:seller/product/:id',
        name: 'product',
        component: () => import('@/pages/marketplace/Product.vue')
      },
      {
        path: 'checkout',
        name: 'checkout',
        meta: { requiresAuth: true, customer: true },
        component: () => import('@/pages/checkout/Checkout.vue')
      },
      {
        path: 'result',
        name: 'result',
        meta: { requiresAuth: true, customer: true },
        component: () => import('@/pages/checkout/Payment.vue')
      },
      {
        path: 'account/orders',
        name: 'customer-orders',
        meta: { requiresAuth: true, customer: true },
        component: () => import('@/pages/checkout/Orders.vue')
      },
      {
        path: 'account/orders/:orderId',
        name: 'customer-order',
        meta: { requiresAuth: true, customer: true },
        component: () => import('@/pages/checkout/Payment.vue')
      },
      {
        path: 'cart',
        name: 'marketplace-cart',
        component: () => import('@/pages/marketplace/Cart.vue')
      },
      {
        path: 'account',
        component: () => import('@/layouts/CustomerLayout.vue'),
        meta: { requiresAuth: true, customer: true },
        children: [
          ...fulfilmentCustomerRoutes,
          ...financeCustomerRoutes,
          ...marketingCustomerRoutes,
          {
            path: 'wallet',
            name: 'customer-wallet',
            component: () => import('@/pages/wallet/Wallet.vue'),
            meta: {
              requiresAuth: true,
              customer: true,
              title: 'My Wallet'
            }
          },
          {
            path: 'wallet/funding-result',
            name: 'wallet-funding-result',
            component: () => import('@/pages/wallet/Wallet.vue'),
            meta: {
              requiresAuth: true,
              customer: true,
              title: 'Wallet Funding'
            }
          },
          { path: '', redirect: '/account/profile' },
          ...['profile', 'addresses', 'wishlist', 'recently-viewed', 'notifications'].map(
            (kind) => ({
              path: kind,
              name: 'customer-' + kind,
              meta: { customerKind: kind },
              component: () => import('@/pages/customer/Account.vue')
            })
          )
        ]
      }
    ]
  }
]
