<script setup lang="ts">
import {ref,onMounted} from 'vue'
import {wallet} from '@/services/wallet'
import {money,errorText} from '@/services/marketplace'
const props=defineProps<{orderId:string;total:number;disabled?:boolean}>(),emit=defineEmits<{paid:[]}>(),data=ref<any>(),busy=ref(false),error=ref(''),confirm=ref(false)
onMounted(async()=>{try{data.value=await wallet.balance()}catch(e){error.value=errorText(e)}})
async function pay(){if(busy.value||props.disabled||!confirm.value)return;busy.value=true;error.value='';try{await wallet.pay(props.orderId);emit('paid')}catch(e){error.value=errorText(e)}finally{busy.value=false;confirm.value=false}}
</script>
<template><section class="cz4-panel"><h2><i class="fa-solid fa-wallet"/> Chopinz Wallet</h2><p v-if="error" role="alert">{{error}}</p><p>Available: {{money(data?.balance_kobo)}}</p><template v-if="data?.settings?.enabled"><p v-if="data.balance_kobo>=total">After payment: {{money(data.balance_kobo-total)}}</p><router-link v-else to="/account/wallet">Fund wallet</router-link><label v-if="data.balance_kobo>=total"><input type="checkbox" v-model="confirm"/> Confirm payment of {{money(total)}}</label><button class="cz4-btn" :disabled="disabled||busy||!confirm||data.balance_kobo<total" @click="pay">{{busy?'Processing…':'Pay with wallet'}}</button></template><p v-else>Wallet payments unavailable.</p></section></template>
