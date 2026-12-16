<script setup lang="ts">
import {ref,onMounted} from 'vue'
import {wallet} from '@/services/wallet'
import {money,errorText} from '@/services/marketplace'
import './wallet.css'
const tab=ref('wallets'),rows=ref<any[]>([]),page=ref(1),total=ref(0),error=ref(''),busy=ref(false),settings=ref<any>()
async function load(){busy.value=true;error.value='';try{const r=await wallet.admin(tab.value,page.value);rows.value=r.items;total.value=r.total;settings.value=await wallet.admin('settings')}catch(e){error.value=errorText(e)}finally{busy.value=false}}
async function save(){busy.value=true;try{settings.value=await wallet.settings(settings.value)}catch(e){error.value=errorText(e)}finally{busy.value=false}}
onMounted(load)
</script>
<template><main class="cz-wallet"><h1>Wallet administration</h1><p v-if="error" role="alert">{{error}}</p><section class="cw-panel" v-if="settings"><h2>Settings</h2><form @submit.prevent="save"><label><input type="checkbox" v-model="settings.enabled"/> Enable funding and payments</label><label>Minimum funding (kobo)<input type="number" v-model.number="settings.minimum_kobo" min="1"/></label><label>Maximum funding (kobo)<input type="number" v-model.number="settings.maximum_kobo" min="1"/></label><button class="cw-primary" :disabled="busy">Save settings</button></form></section><section class="cw-panel"><select v-model="tab" @change="page=1;load()"><option value="wallets">Wallets</option><option value="transactions">Transactions</option><option value="funding-requests">Funding requests</option></select><div class="cw-row" v-for="r in rows" :key="r.id||r.reference||r.user_id"><div><strong>{{r.kind||r.status||'Wallet'}}</strong><small>{{r.user_id}}</small><small>{{r.reference}}</small></div><strong>{{money(r.amount_kobo??r.balance_kobo)}}</strong></div><div class="cw-actions"><button :disabled="busy||page===1" @click="page--;load()">Previous</button><span>{{total}} records</span><button :disabled="busy||page*25>=total" @click="page++;load()">Next</button></div></section></main></template>
