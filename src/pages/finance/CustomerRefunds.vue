<script setup lang="ts">
import {ref,watch} from 'vue'
import {useRoute} from 'vue-router'
import {checkout} from '@/services/checkout'
import {finance} from '@/services/finance'
import {errorText} from '@/services/marketplace'
import FinanceTable from '@/components/finance/FinanceTable.vue'
import RefundForm from '@/components/finance/RefundForm.vue'
import '@/components/finance/finance.css'
const route=useRoute(),data=ref<any>(null),items=ref<any[]>([]),page=ref(1),busy=ref(false),error=ref('');let generation=0
async function load(n=1){const g=++generation;busy.value=true;error.value='';items.value=[];try{const id=String(route.params.orderId);const [d,r]=await Promise.all([checkout.order(id),finance.customerRefunds(id,n)]);if(g!==generation)return;data.value=d;items.value=r.items||[];page.value=n}catch(e){if(g===generation){data.value=null;error.value=errorText(e)}}finally{if(g===generation)busy.value=false}}
watch(()=>route.params.orderId,()=>{data.value=null;load()},{immediate:true})
</script>
<template><div class="czf"><header class="czf-hero"><div><h1>Order refunds</h1><p>{{data?.order?.reference}}</p></div><router-link class="czf-link" :to="{name:'customer-order',params:{orderId:route.params.orderId}}">Back to order</router-link></header><p v-if="error" class="czf-error">{{error}}</p><p v-if="busy">Loading…</p><RefundForm v-if="data&&['success','partially_refunded'].includes(data.payment?.status)" :key="String(route.params.orderId)" :orders="data.seller_orders" @saved="load()"/><section class="czf-card"><h2>Refund history</h2><FinanceTable :items="items" :page="page" :busy="busy" :columns="[{key:'status',title:'Status'},{key:'amount_kobo',title:'Amount'},{key:'reason',title:'Reason'},{key:'created_at',title:'Requested'}]" @page="load"/></section></div></template>
