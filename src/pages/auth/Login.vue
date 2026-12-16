
<script setup lang="ts">
import { ref, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useTask } from '@/components/seller/useTask'
import Feedback from '@/components/seller/Feedback.vue'

import logo from '@/assets/logo.png'
import '@/components/seller/seller.css'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const email = ref('')
const password = ref('')
const show = ref(false)

const isSeller = computed(() => {
  return (
    route.meta.accountType === 'seller' ||
    route.query.type === 'seller'
  )
})

const justRegistered = computed(() => {
  return route.query.registered === 'true'
})

const registerRoute = computed(() => ({
  name: isSeller.value
    ? 'seller-register'
    : 'register'
}))

const { busy, error, run } = useTask()

function login() {
  if (busy.value) return

  return run(async () => {
    await auth.login(
      email.value.trim().toLowerCase(),
      password.value
    )

    password.value = ''

    await router.replace({
      name: isSeller.value
        ? 'seller-businesses'
        : 'home'
    })
  })
}
</script>

<template>
  <div class="cz-auth">

    <!-- Promotional panel -->
    <aside class="cz-promo">

      <img
        :src="logo"
        class="cz-logo"
        alt="Chopinz"
      />

      <div>
        <span>
          {{
            isSeller
              ? 'GROW YOUR BUSINESS'
              : 'SHOP LOCAL. GROW TOGETHER.'
          }}
        </span>

        <h2>
          {{
            isSeller
              ? 'Big opportunities for local businesses.'
              : 'Good things are closer than you think.'
          }}
        </h2>

        <p>
          {{
            isSeller
              ? 'Reach more customers, manage your store and grow your business with Chopinz.'
              : 'Discover local stores and shop your everyday essentials with Chopinz.'
          }}
        </p>
      </div>

      <small>Chopinz · Nigeria</small>

    </aside>

    <!-- Login content -->
    <main class="cz-auth-body">

      <div class="cz-login-form">

        <img
          :src="logo"
          class="cz-logo cz-mobile-logo"
          alt="Chopinz"
        />

        <router-link
          :to="{ name: 'home' }"
          class="cz-link"
        >
          <i class="fa-solid fa-arrow-left mr-2"></i>
          Marketplace
        </router-link>

        <p class="cz-kicker mt-6">
          {{ isSeller ? 'SELLER CENTRE' : 'WELCOME BACK' }}
        </p>

        <h1 class="text-3xl font-bold text-[#14251C]">
          {{
            isSeller
              ? 'Welcome to Seller Centre'
              : 'Welcome back'
          }}
        </h1>

        <p class="text-gray-500 mt-2">
          {{
            isSeller
              ? 'Sign in to manage and grow your business.'
              : 'Sign in to continue shopping on Chopinz.'
          }}
        </p>

        <!-- Registration success -->
        <v-alert
          v-if="justRegistered"
          type="success"
          variant="tonal"
          density="compact"
          rounded="lg"
          class="mt-5"
        >
          Your account has been created successfully.
          Please sign in to continue.
        </v-alert>

        <Feedback
          :error="error"
          :busy="busy"
        />

        <form
          class="cz-form"
          @submit.prevent="login"
        >

          <!-- Email -->
          <label>
            Email address

            <input
              v-model="email"
              type="email"
              autocomplete="email"
              placeholder="you@example.com"
              :disabled="busy"
              required
            />
          </label>

          <!-- Password -->
          <label>
            Password

            <div class="relative">

              <input
                v-model="password"
                :type="show ? 'text' : 'password'"
                autocomplete="current-password"
                placeholder="Enter your password"
                class="w-full !pr-12"
                :disabled="busy"
                required
              />

              <button
                type="button"
                class="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#00532D]"
                :aria-label="show ? 'Hide password' : 'Show password'"
                @click="show = !show"
              >
                <i
                  :class="
                    show
                      ? 'fa-regular fa-eye-slash'
                      : 'fa-regular fa-eye'
                  "
                ></i>
              </button>

            </div>
          </label>

          <!-- Submit -->
          <button
            type="submit"
            class="cz-btn"
            :disabled="busy"
          >

            <v-progress-circular
              v-if="busy"
              indeterminate
              :size="18"
              :width="2"
              color="white"
            />

            {{ busy ? 'Signing in…' : 'Sign in' }}

            <i
              v-if="!busy"
              class="fa-solid fa-arrow-right"
            ></i>

          </button>

        </form>

        <!-- Registration -->
        <p class="cz-muted mt-5">
          New to Chopinz?

          <router-link
            :to="registerRoute"
            class="cz-link"
          >
            Create an account
          </router-link>
        </p>

        <!-- Switch login type -->
        <div class="mt-5 pt-5 border-t border-gray-100">

          <router-link
            v-if="!isSeller"
            :to="{ name: 'seller-login' }"
            class="cz-link inline-flex items-center gap-2"
          >
            <i class="fa-solid fa-store"></i>
            Sign in as a seller
          </router-link>

          <router-link
            v-else
            :to="{ name: 'login' }"
            class="cz-link inline-flex items-center gap-2"
          >
            <i class="fa-solid fa-bag-shopping"></i>
            Sign in as a customer
          </router-link>

        </div>

      </div>

    </main>

  </div>
</template>
