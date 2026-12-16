import type {RouteRecordRaw} from 'vue-router'
export const administrationRoutes:RouteRecordRaw[]=[{path:'/admin/platform',name:'platform-admin',component:()=>import('@/pages/administration/Platform.vue'),meta:{requiresAuth:true,title:'Platform administration'}}]
