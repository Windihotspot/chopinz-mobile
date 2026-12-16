import type {RouteRecordRaw} from 'vue-router'
export const phase2Routes:RouteRecordRaw[]=[
{path:':businessId/products',name:'seller-products',component:()=>import('@/pages/seller/catalogue/Products.vue')},
{path:':businessId/products/new',name:'seller-product-create',component:()=>import('@/pages/seller/catalogue/ProductEditor.vue')},
{path:':businessId/products/:productId',name:'seller-product-edit',component:()=>import('@/pages/seller/catalogue/ProductEditor.vue')},
...['categories','collections','modifiers'].map(kind=>({path:`:businessId/${kind}`,name:`seller-${kind}`,meta:{catalogueKind:kind},component:()=>import('@/pages/seller/catalogue/Organisation.vue')})),
...['inventory','inventory-alerts','inventory-movements','inventory-transfers','product-availability'].map(kind=>({path:`:businessId/${kind}`,name:`seller-${kind}`,meta:{catalogueKind:kind},component:()=>import('@/pages/seller/catalogue/Inventory.vue')}))
]
export const phase2Links=[['products','Products','box'],['products/new','Add product','plus'],['categories','Categories','tags'],['collections','Collections','layer-group'],['modifiers','Modifiers','sliders'],['inventory','Inventory','warehouse'],['inventory-alerts','Low stock','triangle-exclamation'],['inventory-movements','Stock movements','clock-rotate-left'],['inventory-transfers','Stock transfers','right-left'],['product-availability','Availability','toggle-on']]
