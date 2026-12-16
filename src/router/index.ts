import { createRouter, createWebHistory } from 'vue-router'
import { supabase } from '@/services/supabase'

import { phase2Routes } from './phase2'
import { phase3Routes } from './phase3'
import { fulfilmentSellerRoutes, fulfilmentAdminRoutes } from './fulfilment'
import {
  financeSellerRoutes,
  financeAdminRoutes
} from './finance'
import {
  marketingSellerRoutes,
  marketingAdminRoutes
} from './marketing'
import { administrationRoutes } from './administration'
// ==========================================
// ROUTE META
// ==========================================

const auth = {
  layout: 'auth',
  guestOnly: true
}

const seller = {
  layout: 'seller',
  requiresAuth: true
}

// ==========================================
// ROUTER
// ==========================================

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),

  routes: [
    // ==========================================
    // CUSTOMER MARKETPLACE — PHASE 3
    // ==========================================

    ...phase3Routes,

    // ==========================================
    // CUSTOMER AUTHENTICATION
    // ==========================================

    {
      path: '/register',
      name: 'register',
      component: () => import('@/pages/auth/Register.vue'),
      meta: {
        ...auth,
        title: 'Create an account'
      }
    },

    {
      path: '/login',
      name: 'login',
      component: () => import('@/pages/auth/Login.vue'),
      meta: {
        ...auth,
        title: 'Sign in'
      }
    },

    // ==========================================
    // SELLER AUTHENTICATION
    // ==========================================

    {
      path: '/seller/register',
      name: 'seller-register',
      component: () => import('@/pages/auth/Register.vue'),
      meta: {
        ...auth,
        accountType: 'seller',
        title: 'Become a seller'
      }
    },

    {
      path: '/seller/login',
      name: 'seller-login',
      component: () => import('@/pages/auth/Login.vue'),
      meta: {
        ...auth,
        accountType: 'seller',
        title: 'Seller sign in'
      }
    },

    // ==========================================
    // SELLER WORKSPACE
    // ==========================================

    {
      path: '/seller',
      component: () => import('@/layouts/SellerLayout.vue'),
      meta: seller,

      children: [
        ...fulfilmentSellerRoutes,
        ...financeSellerRoutes,
        ...marketingSellerRoutes,
        
        {
          path: '',
          redirect: { name: 'seller-businesses' }
        },

        {
          path: 'businesses',
          name: 'seller-businesses',
          component: () => import('@/pages/seller/MyBusinesses.vue')
        },

        {
          path: 'onboarding/:businessId?',
          name: 'seller-onboarding',
          component: () => import('@/pages/seller/onboarding/BusinessOnboarding.vue')
        },

        {
          path: ':businessId/dashboard',
          name: 'seller-dashboard',
          component: () => import('@/pages/seller/Dashboard.vue')
        },

        {
          path: ':businessId/locations',
          name: 'seller-locations',
          component: () => import('@/pages/seller/Locations.vue')
        },

        {
          path: ':businessId/bank-accounts',
          name: 'seller-bank-accounts',
          component: () => import('@/pages/seller/BankAccounts.vue')
        },

        {
          path: ':businessId/settings',
          name: 'seller-settings',
          component: () => import('@/pages/seller/Settings.vue')
        },

        {
          path: ':businessId/team',
          name: 'seller-team',
          component: () => import('@/pages/seller/Team.vue')
        },

        {
          path: ':businessId/verification',
          name: 'seller-verification',
          component: () => import('@/pages/seller/onboarding/VerificationStatus.vue')
        },

        {
          path: 'onboarding/:businessId/status',
          redirect: (to) => ({
            name: 'seller-verification',
            params: {
              businessId: to.params.businessId
            }
          })
        },

        // Phase 2 — Catalogue and Inventory
        ...phase2Routes
      ]
    },

    // ==========================================
    // PLATFORM ADMINISTRATION
    // ==========================================

    
...fulfilmentAdminRoutes,
...financeAdminRoutes,
...marketingAdminRoutes,
...administrationRoutes,

    // ==========================================
    // FALLBACK
    // ==========================================

    {
      path: '/:pathMatch(.*)*',
      redirect: { name: 'home' }
    }
  ],

  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) {
      return savedPosition
    }

    return {
      top: 0,
      behavior: 'instant'
    }
  }
})

// ==========================================
// AUTHENTICATION GUARD
// ==========================================

router.beforeEach(async (to) => {
  // Allow public marketplace and authentication pages
  if (!to.meta.requiresAuth) {
    return true
  }

  const { data, error } = await supabase.auth.getSession()

  const session = error ? null : data.session

  if (!session) {
    return {
      name: to.meta.customer ? 'login' : 'seller-login',
      query: {
        redirect: to.fullPath
      }
    }
  }

  return true
})

// ==========================================
// PAGE TITLE
// ==========================================

router.afterEach((to) => {
  document.title = to.meta.title
    ? `${to.meta.title} | Chopinz`
    : 'Chopinz — Shop Local, Shop Everything'
})

export default router
