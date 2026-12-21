<script setup lang="ts">
import { ref, computed, nextTick, onMounted, onBeforeUnmount, onActivated, onDeactivated } from 'vue'
import gsap from 'gsap'
import AOS from 'aos'
import HomeWallet from '@/mobile/HomeWallet.vue'
import ProductCard from '@/components/marketplace/ProductCard.vue'
import StoreCard from '@/components/marketplace/StoreCard.vue'
import { get, errorText, media, money } from '@/services/marketplace'
const data = ref<any>({stores: [], products: [], categories: []})
const loading = ref(false), error = ref(''), index = ref(0), paused = ref(false)
const slide = ref<HTMLElement | null>(null)
const featured = computed(() => data.value.products.slice(0, 8))
const product = computed(() => featured.value[index.value])
const categories = [
 {name:'Food', icon:'fa-utensils', match:/food|restaurant|cafe/i},
 {name:'Grocery', icon:'fa-carrot', match:/grocery|groceries|supermarket/i},
 {name:'Retail', icon:'fa-bag-shopping', match:/retail/i},
 {name:'Wholesale', icon:'fa-boxes-stacked', match:/wholesale/i}
]
function categoryLink(c: typeof categories[number]) {
 const found = data.value.categories.find((x:any)=>c.match.test(x.name))
 return found ? {name:'marketplace-stores',query:{category_id:found.id}} : {name:'marketplace-categories'}
}
let timer: ReturnType<typeof setInterval> | undefined
let motion: gsap.Context | undefined
let active = false, generation = 0, busy = false
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
function stop(){clearInterval(timer); timer=undefined}
function start(){stop(); if(active && !paused.value && !reduced() && featured.value.length>1 && !document.hidden) timer=setInterval(()=>{void move(1)},6000)}
async function animate(direction=1){
 await nextTick(); if(!active || !slide.value || reduced()) return
 motion?.revert(); motion=gsap.context(()=>{
 const tl=gsap.timeline({defaults:{ease:'power3.out'}})
 tl.from('.discovery-photo',{x:direction*45,scale:.72,opacity:0,duration:.65,ease:'back.out(1.5)'})
 .from('.discovery-copy > *',{y:18,opacity:0,stagger:.08,duration:.38},'-=.38')
 },slide.value)
}
async function move(delta:number, target?:number){
 if(busy || featured.value.length<2) return
 busy=true; try { motion?.revert(); index.value=target ?? (index.value+delta+featured.value.length)%featured.value.length; await animate(delta>=0?1:-1) } finally {busy=false;start()}
}
let touch:{x:number;y:number}|null=null
function touchStart(e:TouchEvent){const t=e.touches[0]; if(t){touch={x:t.clientX,y:t.clientY};stop()}}
function touchEnd(e:TouchEvent){const t=e.changedTouches[0]; if(touch && t){const dx=t.clientX-touch.x,dy=t.clientY-touch.y;if(Math.abs(dx)>45 && Math.abs(dx)>Math.abs(dy)*1.25) void move(dx<0?1:-1)} touch=null;start()}
function toggle(){paused.value=!paused.value;start()}
async function load(){
 if(loading.value)return; loading.value=true;error.value='';const g=++generation
 try {const result=await get('marketplace-home',{limit:12});if(g!==generation)return;data.value={stores:result.stores||[],products:result.products||[],categories:result.categories||[]};index.value=0;await animate()}
 catch(e){if(g===generation)error.value=errorText(e)}finally{if(g===generation){loading.value=false;await nextTick();if(active){AOS.refresh();start()}}}
}
function activate(){active=true;start()}
function deactivate(){active=false;stop();motion?.revert()}
onMounted(()=>{activate();document.addEventListener('visibilitychange',start);void load()})
onActivated(activate);onDeactivated(deactivate)
onBeforeUnmount(()=>{deactivate();generation++;document.removeEventListener('visibilitychange',start)})
</script>
<template>
 <main class="customer-home">
  <HomeWallet />
  <section v-if="product" class="discovery" aria-label="Featured products" @keydown.left.prevent="move(-1)" @keydown.right.prevent="move(1)">
   <div class="home-heading"><div><small>CURATED FOR YOU</small><h2>Discover something new.</h2></div><button class="circle" type="button" :aria-label="paused?'Play slideshow':'Pause slideshow'" @click="toggle"><i :class="['fa-solid',paused?'fa-play':'fa-pause']"/></button></div>
   <div class="discovery-stage" @touchstart.passive="touchStart" @touchend.passive="touchEnd" @touchcancel="touch=null;start()">
    <div ref="slide" :key="product.id" class="discovery-slide" :class="'tone-'+index%3">
     <span class="feature-tag"><i class="fa-solid fa-sparkles"/> CHOPINZ PICKS</span>
     <div class="discovery-photo"><img v-if="product.image_path" :src="media(product.image_path)" :alt="product.name"/><i v-else class="fa-solid fa-basket-shopping"/></div>
     <div class="discovery-copy"><small>{{product.store_name}}</small><h3>{{product.name}}</h3><strong>{{money(product.price_kobo)}}</strong><router-link class="view-product" :to="{name:'product',params:{seller:product.store_slug,id:product.slug}}">View product <i class="fa-solid fa-arrow-up-right-from-square"/></router-link></div>
    </div>
   </div>
   <div class="discovery-controls"><button class="circle" aria-label="Previous product" :disabled="featured.length<2" @click="move(-1)"><i class="fa-solid fa-chevron-left"/></button><div class="dots"><button v-for="(p,i) in featured" :key="p.id" :class="{selected:i===index}" :aria-label="'Show product '+(i+1)" :aria-current="i===index?'true':undefined" @click="move(i-index,i)"/></div><button class="circle" aria-label="Next product" :disabled="featured.length<2" @click="move(1)"><i class="fa-solid fa-chevron-right"/></button></div>
  </section>
  <section class="home-section" data-aos="fade-up"><div class="home-heading"><h2>Shop by category</h2><router-link :to="{name:'marketplace-categories'}">See all</router-link></div><div class="category-grid"><router-link v-for="c in categories" :key="c.name" :to="categoryLink(c)"><span><i :class="['fa-solid',c.icon]"/></span>{{c.name}}</router-link></div></section>
  <p v-if="error" class="mp-error" role="alert">{{error}} <button @click="load">Retry</button></p>
  <div v-if="loading" class="mp-skeleton-grid"><div v-for="i in 4" :key="i" class="mp-skeleton"/></div>
  <template v-else-if="!error"><section class="home-section" data-aos="fade-up"><div class="home-heading"><h2>Popular stores</h2><router-link to="/stores">See all</router-link></div><div class="store-strip"><StoreCard v-for="s in data.stores" :key="s.id" :store="s"/></div><p v-if="!data.stores.length">New stores are coming soon.</p></section><section class="home-section" data-aos="fade-up"><div class="home-heading"><h2>Explore products</h2><router-link to="/products">See all</router-link></div><div class="product-grid"><ProductCard v-for="p in data.products" :key="p.id" :product="p"/></div><p v-if="!data.products.length">No published products yet.</p></section></template>
 </main>
</template>
<style scoped>
.customer-home{max-width:760px;margin:auto;padding:12px 14px 32px;display:grid;gap:24px;color:#173b26}.home-heading{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}.home-heading h2{font-size:19px;line-height:1.25;font-weight:750;margin:0;letter-spacing:-.5px}.home-heading small{font-size:10px;letter-spacing:1.8px;color:#52745d;font-weight:700}.home-heading a{font-size:12px;font-weight:700;color:#00532d;white-space:nowrap}.discovery-stage{touch-action:pan-y;overflow:hidden;border-radius:24px}.discovery-slide{position:relative;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:center;min-height:245px;padding:36px 16px 18px;gap:12px;background:linear-gradient(135deg,#eaf3df,#d6e8c6);overflow:hidden}.tone-1{background:linear-gradient(135deg,#fff1dc,#f3dfbb)}.tone-2{background:linear-gradient(135deg,#e3f4ed,#cce8db)}.feature-tag{position:absolute;top:14px;left:16px;font-size:10px;font-weight:800;letter-spacing:1px;color:#00532d}.discovery-photo{grid-column:2;grid-row:1;display:grid;place-items:center;aspect-ratio:1;border-radius:50%;background:#ffffff70;box-shadow:0 12px 30px #00532d12;overflow:hidden}.discovery-photo img{width:100%;height:100%;object-fit:contain}.discovery-photo>i{font-size:46px;color:#00532d}.discovery-copy{grid-column:1;grid-row:1;display:flex;flex-direction:column;align-items:flex-start;gap:8px;min-width:0}.discovery-copy small{font-size:11px;color:#52745d}.discovery-copy h3{font-size:clamp(18px,5vw,28px);line-height:1.1;font-weight:800;margin:0;overflow-wrap:anywhere}.discovery-copy strong{font-size:19px;color:#00532d}.view-product{display:inline-flex;align-items:center;gap:6px;background:#00532d;color:white;border-radius:12px;padding:11px 12px;font-size:11px;font-weight:700;text-decoration:none}.circle{width:40px;height:40px;border-radius:50%;border:1px solid #dce8df;background:white;color:#00532d;display:grid;place-items:center;flex-shrink:0}.circle:disabled{opacity:.4}.discovery-controls{display:flex;justify-content:space-between;align-items:center;margin-top:10px}.dots{display:flex;align-items:center;gap:4px}.dots button{width:14px;height:28px;background:transparent;position:relative;border:0;padding:0}.dots button:after{content:'';position:absolute;inset:11px 3px;background:#c4d5c8;border-radius:8px}.dots button.selected{width:28px}.dots button.selected:after{background:#00532d}.category-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.category-grid a{display:grid;justify-items:center;gap:8px;font-size:12px;font-weight:650;color:#173b26;text-decoration:none}.category-grid span{display:grid;place-items:center;width:56px;height:56px;border-radius:19px;background:#edf5e9;color:#00532d;font-size:22px}.store-strip{display:grid;grid-auto-flow:column;grid-auto-columns: minmax(0,78%);gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:8px}.store-strip>*{scroll-snap-align:start;min-width:0}.product-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.product-grid>*{min-width:0}.customer-home button:focus-visible,.customer-home a:focus-visible{outline:2px solid #008c45;outline-offset:3px}@media(min-width:600px){.store-strip{grid-auto-columns:45%}.discovery-slide{min-height:310px}.product-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(prefers-reduced-motion:reduce){.customer-home *{scroll-behavior:auto!important}}
</style>
