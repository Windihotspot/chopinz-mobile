<script setup lang="ts">
import {ref,onMounted} from 'vue'
import {get,post,patch,remove,errorText} from '@/services/marketing'
import '@/components/marketing/marketing.css'
const busy=ref(false),error=ref(''),notice=ref('');async function run(fn:()=>Promise<void>){if(busy.value)return;busy.value=true;error.value='';notice.value='';try{await fn()}catch(e){error.value=errorText(e)}finally{busy.value=false}}
const items=ref<any[]>([]),page=ref(1);async function load(){items.value=(await get('marketplace-promotions',{page:page.value})).items}onMounted(()=>run(load))
</script>
<template><div class="czm"><header class="czm-hero"><h1>Discover what's new</h1><p>Announcements from Chopinz sellers</p></header><div class="czm-grid"><article v-for="c in items" :key="c.id" class="czm-card"><h2>{{c.title}}</h2><p>{{c.description}}</p><p class="czm-muted">Until {{new Date(c.ends_at).toLocaleDateString()}}</p></article></div><p v-if="!busy&&!items.length">No announcements right now.</p><button :disabled="busy||page===1" @click="page--;run(load)">Previous</button><button :disabled="busy||items.length<25" @click="page++;run(load)">Next</button><p v-if="error" class="czm-error" role="alert">{{error}}</p><p v-if="notice" role="status">{{notice}}</p><p v-if="busy">Loading…</p></div></template>