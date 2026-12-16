
<script setup lang="ts">
import {
  ref,
  onMounted,
  nextTick
} from 'vue'

import { useRouter } from 'vue-router'
import AOS from 'aos'
import { IonApp } from '@ionic/vue'

import AppLoader from '@/components/common/AppLoader.vue'
import { supabase } from '@/services/supabase'

const router = useRouter()

const showLoader = ref(true)
const appReady = ref(false)

function delay(ms: number) {
  return new Promise<void>(
    resolve => setTimeout(resolve, ms)
  )
}

async function initializeApp() {
  const minimumLoadingTime = delay(1800)

  try {
    await Promise.all([
      router.isReady(),

      supabase.auth.getSession().then(({ error }) => {
        if (error) throw error
      }),

      minimumLoadingTime
    ])
  } catch (error) {
    console.error(
      'Application initialization failed:',
      error
    )

    await minimumLoadingTime
  } finally {
    // Tell the loader to finish its animation
    appReady.value = true
  }
}

async function handleAnimationComplete() {
  // Remove loader after the logo drives away
  showLoader.value = false

  await nextTick()

  AOS.refreshHard()
}

onMounted(initializeApp)
</script>

<template>
  <ion-app><v-app>

    <!-- Animated splash screen -->
    <AppLoader
      v-if="showLoader"
      :ready="appReady"
      @complete="handleAnimationComplete"
    />

    <!-- Application content -->
    <v-main>
      <router-view v-if="appReady" />
    </v-main>

  </v-app></ion-app>
</template>
