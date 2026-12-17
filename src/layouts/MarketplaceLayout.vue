<script setup lang="ts">
import {ref,onMounted,onUnmounted,nextTick,watch} from 'vue'
import {useRoute,useRouter} from 'vue-router'
import {IonPage,IonContent,IonHeader,IonFooter,IonToolbar,IonRefresher,IonRefresherContent} from '@ionic/vue'
import {supabase} from '@/services/supabase'
import {useMarketplaceCart} from '@/stores/cart'
import CartDrawer from '@/components/marketplace/CartDrawer.vue'
import logo from '@/assets/logo.png'
import AOS from 'aos'
import '@/components/marketplace/marketplace.css'
import '@/components/marketplace/customer-design.css'
const cart=useMarketplaceCart(),route=useRoute(),router=useRouter(),search=ref(''),city=ref(localStorage.getItem('chopinz-city')||''),locationOpen=ref(false),content=ref<any>(),revision=ref(0)
const tabs=[['/','Home','fa-house'],['/stores','Stores','fa-store'],['/cart','Basket','fa-basket-shopping'],['/account/wallet','Wallet','fa-wallet'],['/account','Account','fa-user']]
function active(path:string){return path==='/'?route.path==='/'||route.path==='/home':path==='/account'?route.path.startsWith('/account')&&!route.path.startsWith('/account/wallet'):route.path.startsWith(path)}
function find(){if(search.value.trim())router.push({name:'marketplace-search',query:{search:search.value.trim()}})}
function nearby(){localStorage.setItem('chopinz-city',city.value);locationOpen.value=false;router.push({name:'marketplace-stores',query:{city:city.value}})}
async function refresh(e:any){try{await cart.sync();revision.value++}finally{e.target.complete()}}
let sub: ReturnType<typeof supabase.auth.onAuthStateChange>['data']['subscription'] | undefined
let timer: ReturnType<typeof setTimeout> | undefined
let lastUser: string | null | undefined
onMounted(() => {
  sub = supabase.auth.onAuthStateChange((_event, session) => {
    const next = session?.user.id ?? null
    if (next === lastUser) return
    lastUser = next
    clearTimeout(timer)
    timer = setTimeout(() => { cart.sync().catch(() => {}) }, 0)
  }).data.subscription
})
onUnmounted(() => { sub?.unsubscribe(); clearTimeout(timer) })
watch(()=>route.fullPath,async()=>{await nextTick();content.value?.$el?.scrollToTop(0);AOS.refreshHard()})
</script>
<template><ion-page class="mp cz-marketplace cm-market"><ion-header class="ion-no-border"><ion-toolbar><div class="cm-header"><router-link to="/"><img :src="logo" alt="Chopinz"/></router-link><button class="cm-location" @click="locationOpen=!locationOpen"><i class="fa-solid fa-location-dot"/><span>{{city||'Choose city'}}</span><i class="fa-solid fa-chevron-down"/></button><router-link to="/account/notifications" aria-label="Notifications" class="cm-icon"><i class="fa-regular fa-bell"/></router-link></div><form v-if="locationOpen" class="cm-search" @submit.prevent="nearby"><input v-model="city" required placeholder="Enter your city"/><button>Find</button></form><form class="cm-search" @submit.prevent="find"><i class="fa-solid fa-magnifying-glass"/><input v-model="search" aria-label="Search" placeholder="Search stores and products"/><button aria-label="Submit search"><i class="fa-solid fa-arrow-right"/></button></form></ion-toolbar></ion-header><ion-content ref="content" :scroll-events="true" @ionScroll="AOS.refresh()"><ion-refresher slot="fixed" @ionRefresh="refresh"><ion-refresher-content/></ion-refresher><main class="mp-shell mp-content cm-content"><router-view v-slot="{Component}"><component :is="Component" :key="route.fullPath+revision"/></router-view></main></ion-content><ion-footer class="ion-no-border"><nav class="cm-tabs"><router-link v-for="t in tabs" :key="t[0]" :to="t[0]" :class="{selected:active(t[0])}"><span><i :class="['fa-solid',t[2]]"/><b v-if="t[0]==='/cart'&&cart.count">{{cart.count}}</b></span>{{t[1]}}</router-link></nav></ion-footer><CartDrawer/></ion-page></template>
