import type {RouteRecordRaw} from 'vue-router'
export const fulfilmentSellerRoutes:RouteRecordRaw[]=[{path:':businessId/orders',name:'seller-orders',meta:{requiresAuth:true},component:()=>import('@/pages/fulfilment/SellerOrders.vue')}]
export const fulfilmentCustomerRoutes:RouteRecordRaw[]=[{path:'account/orders/:orderId/tracking/:sellerOrderId',name:'order-tracking',meta:{requiresAuth:true,customer:true},component:()=>import('@/pages/fulfilment/OrderTracking.vue')}]
export const fulfilmentAdminRoutes:RouteRecordRaw[]=[{path:'/admin/delivery',name:'delivery-admin',meta:{requiresAuth:true},component:()=>import('@/pages/fulfilment/DeliveryAdmin.vue')}]
