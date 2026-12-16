<script setup lang="ts">
import {money} from '@/services/marketplace'
import {date,label} from '@/services/finance'
defineProps<{items:any[],columns:{key:string,title:string}[],page:number,total?:number,busy:boolean}>()
const emit=defineEmits<{(e:'page',n:number):void}>()
function display(key:string,v:any){return key.endsWith('_kobo')?money(v):key.endsWith('_at')?date(v):label(v)}
</script>
<template><div class="czf-table"><table><thead><tr><th v-for="c in columns" :key="c.key">{{c.title}}</th><th v-if="$slots.actions">Actions</th></tr></thead><tbody><tr v-for="r in items" :key="r.id"><td v-for="c in columns" :key="c.key"><span v-if="c.key==='status'" class="czf-pill" :data-status="r.status">{{label(r.status)}}</span><template v-else>{{display(c.key,r[c.key])}}</template></td><td v-if="$slots.actions"><slot name="actions" :item="r"/></td></tr></tbody></table><p v-if="!items.length" class="czf-muted">{{busy?'Loading…':'No records found.'}}</p></div><div class="czf-row"><button :disabled="busy||page<=1" @click="emit('page',page-1)">Previous</button><span>Page {{page}} <template v-if="total!==undefined">· {{total}} records</template></span><button :disabled="busy||(total!==undefined?page*50>=total:items.length<50)" @click="emit('page',page+1)">Next</button></div></template>
