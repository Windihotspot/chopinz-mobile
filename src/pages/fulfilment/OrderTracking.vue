<script setup lang="ts">
import {computed} from 'vue';import {useRoute} from 'vue-router';import TrackingPanel from '@/components/fulfilment/TrackingPanel.vue';import '@/components/fulfilment/fulfilment.css';const route=useRoute();const id=computed(()=>String(route.params.sellerOrderId));
</script>
<template><div class="czf"><router-link :to="{name:'customer-order',params:{orderId:route.params.orderId}}">← Back to order</router-link><header class="czf-hero"><p>CHOPINZ · TRACKING</p><h1>Good things are on the way.</h1><p>Follow your seller's progress, from preparation to collection or delivery.</p></header><TrackingPanel :id="id" customer/></div></template>
