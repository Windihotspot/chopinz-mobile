import type {RouteRecordRaw} from 'vue-router'
export const marketingSellerRoutes:RouteRecordRaw[]=[{path:':businessId/marketing',name:'seller-marketing',component:()=>import('@/pages/marketing/SellerMarketing.vue'),meta:{requiresAuth:true}}]
export const marketingCustomerRoutes:RouteRecordRaw[]=[{path:'account/marketing',name:'customer-marketing',component:()=>import('@/pages/marketing/CustomerMarketing.vue'),meta:{requiresAuth:true,customer:true}},{path:'promotions',name:'marketplace-promotions',component:()=>import('@/pages/marketing/Promotions.vue')}]
export const marketingAdminRoutes:RouteRecordRaw[]=[{path:'/admin/marketing',name:'marketing-admin',component:()=>import('@/pages/marketing/MarketingAdmin.vue'),meta:{requiresAuth:true}}]
