import type {RouteRecordRaw} from 'vue-router'
export const financeSellerRoutes:RouteRecordRaw[]=[{path:':businessId/finance',name:'seller-finance',component:()=>import('@/pages/finance/SellerFinance.vue'),meta:{requiresAuth:true}}]
export const financeCustomerRoutes:RouteRecordRaw[]=[{path:'account/orders/:orderId/refunds',name:'customer-refunds',component:()=>import('@/pages/finance/CustomerRefunds.vue'),meta:{requiresAuth:true,customer:true}}]
export const financeAdminRoutes:RouteRecordRaw[]=[{path:'/admin/finance',name:'finance-admin',component:()=>import('@/pages/finance/FinanceAdmin.vue'),meta:{requiresAuth:true}}]
