<script setup lang="ts">
import {media,money} from '@/services/marketplace'
defineProps<{product:any}>()
</script>
<template><router-link class="mp-product mp-card" :to="{name:'product',params:{seller:product.store_slug,id:product.slug}}"><div class="mp-product-photo"><img v-if="product.image_path" :src="media(product.image_path)" :alt="product.name" loading="lazy"/><i v-else class="fa-solid fa-basket-shopping mp-placeholder"/><span class="mp-float"><i class="fa-solid fa-arrow-up-right-from-square"/></span></div><div class="mp-card-body"><small>{{product.store_name}}</small><h3>{{product.name}}</h3><div class="mp-between"><strong>{{money(product.price_kobo)}}</strong><span class="mp-round"><i class="fa-solid fa-plus"/></span></div></div></router-link></template>
