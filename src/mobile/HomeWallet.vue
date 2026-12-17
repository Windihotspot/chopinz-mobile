<script setup lang="ts">
import {ref,onMounted,onUnmounted} from 'vue'
import {supabase} from '@/services/supabase'
import {wallet} from '@/services/wallet'
import {money} from '@/services/marketplace'
const signed=ref(false), balance=ref<number|null>(null), busy=ref(true), failed=ref(false), visible=ref(true)
let generation=0
async function refresh(){const g=++generation;busy.value=true;failed.value=false;balance.value=null;try{const {data,error}=await supabase.auth.getSession();if(error)throw error;if(g!==generation)return;signed.value=!!data.session;if(!signed.value)return;const r=await wallet.balance();const n=r?.balance_kobo??r?.wallet?.balance_kobo;if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid balance');if(g===generation)balance.value=n}catch{if(g===generation)failed.value=true}finally{if(g===generation)busy.value=false}}
let sub: ReturnType<typeof supabase.auth.onAuthStateChange>['data']['subscription'] | undefined
let timer: ReturnType<typeof setTimeout> | undefined
let lastUser: string | null | undefined
onMounted(() => {
  sub = supabase.auth.onAuthStateChange((_event, session) => {
    const next = session?.user.id ?? null
    if (next === lastUser) return
    lastUser = next
    generation++
    signed.value = !!next
    balance.value = null
    failed.value = false
    busy.value = !!next
    clearTimeout(timer)
    if (next) timer = setTimeout(() => { void refresh() }, 0)
  }).data.subscription
})
onUnmounted(() => { generation++; clearTimeout(timer); sub?.unsubscribe() })
</script>
<template><section class="cm-wallet" data-aos="fade-up"><div class="cm-wallet-top"><span><i class="fa-solid fa-wallet"/> CHOPINZ WALLET</span><button v-if="signed" @click="visible=!visible" aria-label="Toggle balance"><i :class="visible?'fa-solid fa-eye':'fa-solid fa-eye-slash'"/></button></div><small>Available balance</small><h2>{{busy?'Loading…':!signed?'Your money, your way':failed?'Unavailable':visible&&balance!==null?money(balance):'••••••'}}</h2><div class="cm-wallet-actions"><router-link :to="signed?'/account/wallet':{name:'login',query:{redirect:'/account/wallet'}}"><i class="fa-solid fa-plus"/> {{signed?'Add money':'Sign in'}}</router-link><router-link v-if="signed" to="/account/wallet">Transactions <i class="fa-solid fa-arrow-right"/></router-link><button v-if="failed" @click="refresh">Retry</button></div></section></template>
