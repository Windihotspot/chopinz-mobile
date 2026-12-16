<script setup lang="ts">
import {media} from '@/services/marketplace'
defineProps<{store:any}>()
</script>
<template><router-link class="mp-card mp-store" :to="{name:'store',params:{seller:store.slug}}"><div class="mp-store-cover"><img v-if="store.cover_path" :src="media(store.cover_path,'business-media')" :alt="store.name" loading="lazy"/><i v-else class="fa-solid fa-store mp-placeholder"/></div><div class="mp-card-body"><div class="mp-store-logo"><img v-if="store.logo_path" :src="media(store.logo_path,'business-media')" alt=""/><i v-else class="fa-solid fa-store"/></div><h3>{{store.name}}</h3><p>{{store.description||'Explore this local store'}}</p><span class="mp-link">Shop store <i class="fa-solid fa-arrow-right"/></span></div></router-link></template>
