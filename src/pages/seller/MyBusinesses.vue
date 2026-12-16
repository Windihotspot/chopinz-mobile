<script setup lang="ts">
import { onMounted } from 'vue'
import { useBusinessStore } from '@/stores/business'
import { BusinessService } from '@/services/business'
import { useTask } from '@/components/seller/useTask'
import Feedback from '@/components/seller/Feedback.vue'
const store = useBusinessStore()
const { busy, error, run } = useTask()
onMounted(() =>
  run(async () => {
    await store.list()
  })
)
</script>
<template>
  <div class="cz-heading">
    <div>
      <h1>My businesses</h1>
      <p>Manage all your stores from one account.</p>
    </div>
    <router-link to="/seller/onboarding" class="cz-btn"
      ><i class="fa-solid fa-plus" /> New business</router-link
    >
  </div>
  <Feedback :error="error" :busy="busy" />
  <div v-if="!busy && !error && !store.businesses.length" class="cz-card">
    <h2>Start your first business</h2>
    <p class="cz-muted mb-4">Create a store and submit it for verification.</p>
    <router-link to="/seller/onboarding" class="cz-btn">Get started</router-link>
  </div>
  <div class="cz-grid">
    <article v-for="m in store.businesses" :key="m.business.id" class="cz-card">
      <img
        v-if="m.business.logo_path"
        :src="BusinessService.media(m.business.logo_path)"
        class="cz-preview"
        alt="Store logo"
      />
      <h2>{{ m.business.name }}</h2>
      <p class="cz-muted">{{ m.role }} · {{ m.business.slug }}</p>
      <div class="cz-actions my-4">
        <span class="cz-pill">{{ m.business.verification_status }}</span
        ><span class="cz-pill">{{ m.business.publication_status }}</span>
      </div>
      <div class="cz-actions">
        <router-link :to="`/seller/${m.business.id}/dashboard`" class="cz-btn"
          >Open workspace</router-link
        ><router-link
          v-if="m.role === 'owner' && m.business.verification_status !== 'approved'"
          :to="`/seller/onboarding/${m.business.id}`"
          class="cz-outline"
          >Continue setup</router-link
        >
      </div>
    </article>
  </div>
</template>
