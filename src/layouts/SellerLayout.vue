<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useBusinessStore } from '@/stores/business'
import { useAuthStore } from '@/stores/auth'
import { useTask } from '@/components/seller/useTask'
import Feedback from '@/components/seller/Feedback.vue'
import logo from '@/assets/logo.png'
import '@/components/seller/seller.css'
import { phase2Links } from '@/router/phase2'

const route = useRoute(),
  router = useRouter(),
  store = useBusinessStore(),
  auth = useAuthStore(),
  mobile = ref(false)
const id = computed(() => String(route.params.businessId || ''))
const { busy, error, run } = useTask()
watch(
  id,
  async (v) => {
    mobile.value = false
    store.current = null
    if (v)
      await run(async () => {
        await store.load(v)
      })
  },
  { immediate: true }
)
watch(
  () => route.path,
  () => (mobile.value = false)
)
const links = [
  ['dashboard', 'Overview', 'chart-pie'],
  ['orders', 'Orders', 'clipboard-list'],
  ['finance', 'Finance', 'wallet'],
  ...phase2Links,

  ['locations', 'Locations', 'location-dot'],
  ['bank-accounts', 'Bank accounts', 'building-columns'],
  ['marketing', 'Marketing', 'bullhorn'],
  ['settings', 'Settings', 'gear'],
  ['team', 'Team', 'users'],
  ['verification', 'Verification', 'shield-halved']
]
async function logout() {
  await run(async () => {
    await auth.logout()
    await router.replace('/login')
  })
}
</script>
<template>
  <div class="cz-layout">
    <button v-if="mobile" class="cz-scrim" aria-label="Close menu" @click="mobile = false" />
    <aside :class="['cz-sidebar', { 'cz-open': mobile }]">
      <router-link to="/seller/businesses"
        ><img :src="logo" alt="Chopinz" class="cz-logo" /></router-link
      ><small>SELLER WORKSPACE</small
      ><router-link to="/seller/businesses"
        ><i class="fa-solid fa-store" /> My businesses</router-link
      ><template v-if="id"
        ><div class="cz-store-name">{{ store.current?.name || 'Business workspace' }}</div>
        <router-link v-for="l in links" :key="l[0]" :to="`/seller/${id}/${l[0]}`"
          ><i :class="`fa-solid fa-${l[2]}`" />{{ l[1] }}</router-link
        ></template
      >
      <div class="cz-side-bottom">
        <router-link to="/home"><i class="fa-solid fa-bag-shopping" /> Marketplace</router-link
        ><button @click="logout">
          <i class="fa-solid fa-arrow-right-from-bracket" /> Sign out
        </button>
      </div>
    </aside>
    <section class="cz-work">
      <header class="cz-top">
        <button class="cz-menu" aria-label="Open menu" @click="mobile = true">
          <i class="fa-solid fa-bars" /></button
        ><span>Seller centre</span
        ><router-link to="/seller/businesses" class="cz-link">Switch business</router-link>
      </header>
      <main class="cz-main">
        <Feedback :error="error" :busy="busy" /><router-view :key="route.path" />
      </main>
    </section>
  </div>
</template>
