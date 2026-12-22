
<script setup lang="ts">
import {
  ref,
  onMounted,
  onUnmounted,
  nextTick,
  watch
} from 'vue'

import { useRoute, useRouter } from 'vue-router'

import {
  IonPage,
  IonContent,
  IonHeader,
  IonFooter,
  IonToolbar,
  IonRefresher,
  IonRefresherContent
} from '@ionic/vue'

import gsap from 'gsap'
import AOS from 'aos'

import { supabase } from '@/services/supabase'
import { useMarketplaceCart } from '@/stores/cart'

import CartDrawer from '@/components/marketplace/CartDrawer.vue'
import logo from '@/assets/logo.png'

import '@/components/marketplace/marketplace.css'
import '@/components/marketplace/customer-design.css'

/* ==========================================
   STATE
========================================== */

const cart = useMarketplaceCart()
const route = useRoute()
const router = useRouter()

const search = ref('')
const city = ref(localStorage.getItem('chopinz-city') || '')
const cityDraft = ref(city.value)
const locationOpen = ref(false)

const content = ref<any>()
const revision = ref(0)

const headerRef = ref<HTMLElement | null>(null)
const footerRef = ref<HTMLElement | null>(null)
const locationInput = ref<HTMLInputElement | null>(null)

let headerContext: gsap.Context | undefined
let footerContext: gsap.Context | undefined

let sub:
  | ReturnType<
      typeof supabase.auth.onAuthStateChange
    >['data']['subscription']
  | undefined

let timer: ReturnType<typeof setTimeout> | undefined
let lastUser: string | null | undefined

let refreshing = false

/* ==========================================
   NAVIGATION
========================================== */

const tabs = [
  {
    path: '/',
    label: 'Home',
    icon: 'fa-house'
  },
  {
    path: '/stores',
    label: 'Stores',
    icon: 'fa-store'
  },
  {
    path: '/cart',
    label: 'Basket',
    icon: 'fa-basket-shopping'
  },
  {
    path: '/account/wallet',
    label: 'Wallet',
    icon: 'fa-wallet'
  },
  {
    path: '/account',
    label: 'Account',
    icon: 'fa-user'
  }
]

function active(path: string) {
  if (path === '/') {
    return route.path === '/' || route.path === '/home'
  }

  if (path === '/account') {
    return (
      route.path.startsWith('/account') &&
      !route.path.startsWith('/account/wallet')
    )
  }

  return (
    route.path === path ||
    route.path.startsWith(`${path}/`)
  )
}

/* ==========================================
   SEARCH
========================================== */

function find() {
  const value = search.value.trim()

  if (!value) return

  locationOpen.value = false

  void router.push({
    name: 'marketplace-search',
    query: {
      search: value
    }
  })
}

function clearSearch() {
  search.value = ''
}

/* ==========================================
   LOCATION
========================================== */

async function openLocation() {
  locationOpen.value = !locationOpen.value

  if (locationOpen.value) {
    cityDraft.value = city.value

    await nextTick()

    locationInput.value?.focus()
  }
}

function nearby() {
  const value = cityDraft.value.trim()

  if (!value) return

  city.value = value

  localStorage.setItem(
    'chopinz-city',
    value
  )

  locationOpen.value = false

  void router.push({
    name: 'marketplace-stores',
    query: {
      city: value
    }
  })
}

function closeLocation() {
  locationOpen.value = false
}

/* ==========================================
   GSAP ANIMATIONS
========================================== */

function reducedMotion() {
  return window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches
}

function animateHeader() {
  if (!headerRef.value || reducedMotion()) return

  headerContext?.revert()

  headerContext = gsap.context(() => {
    const tl = gsap.timeline({
      defaults: {
        ease: 'power3.out'
      }
    })

    tl.from('.cm-brand', {
      opacity: 0,
      x: -22,
      duration: 0.65,
      clearProps: 'opacity,transform'
    })

    .from(
      '.cm-header-actions > *',
      {
        opacity: 0,
        y: -15,
        scale: 0.9,
        stagger: 0.09,
        duration: 0.55,
        clearProps: 'opacity,transform'
      },
      '-=0.45'
    )

    .from(
      '.cm-search-premium',
      {
        opacity: 0,
        y: 18,
        scale: 0.96,
        duration: 0.65,
        ease: 'back.out(1.3)',
        clearProps: 'opacity,transform'
      },
      '-=0.35'
    )

    .from(
      '.cm-header-caption',
      {
        opacity: 0,
        y: 8,
        duration: 0.4,
        clearProps: 'opacity,transform'
      },
      '-=0.25'
    )

    gsap.to('.cm-orb-one', {
      x: -15,
      y: 10,
      duration: 6,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut'
    })

    gsap.to('.cm-orb-two', {
      x: 20,
      y: -12,
      duration: 7,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut'
    })
  }, headerRef.value)
}

function animateFooter() {
  if (!footerRef.value || reducedMotion()) return

  footerContext?.revert()

  footerContext = gsap.context(() => {
    gsap.from('.cm-tab', {
      opacity: 0,
      y: 18,
      duration: 0.5,
      stagger: 0.07,
      ease: 'power3.out',
      clearProps: 'opacity,transform'
    })
  }, footerRef.value)
}

function animateTab(event: MouseEvent) {
  if (reducedMotion()) return

  const target = event.currentTarget as HTMLElement
  const icon = target.querySelector('.cm-tab-icon')

  if (!icon) return

  gsap.fromTo(
    icon,
    {
      scale: 0.8
    },
    {
      scale: 1,
      duration: 0.55,
      ease: 'elastic.out(1, 0.45)',
      overwrite: true,
      clearProps: 'transform'
    }
  )
}

/* ==========================================
   PULL TO REFRESH
========================================== */

async function refresh(event: any) {
  if (refreshing) {
    await event.target.complete()
    return
  }

  refreshing = true

  try {
    await cart.sync()

    revision.value++
  } catch (error) {
    console.error(
      '[MARKETPLACE REFRESH]',
      error
    )
  } finally {
    refreshing = false

    await event.target.complete()
  }
}

/* ==========================================
   AUTHENTICATION LISTENER

   Only synchronize the cart when the
   authenticated user actually changes.
========================================== */

onMounted(() => {
  sub = supabase.auth.onAuthStateChange(
    (_event, session) => {
      const next = session?.user.id ?? null

      if (next === lastUser) return

      lastUser = next

      clearTimeout(timer)

      timer = setTimeout(() => {
        cart.sync().catch((error) => {
          console.error(
            '[CART SYNC]',
            error
          )
        })
      }, 0)
    }
  ).data.subscription

  void nextTick().then(() => {
    animateHeader()
    animateFooter()
  })
})

/* ==========================================
   ROUTE CHANGES
========================================== */

watch(
  () => route.fullPath,
  async () => {
    locationOpen.value = false

    await nextTick()

    content.value?.$el?.scrollToTop(0)

    AOS.refreshHard()
  }
)

/* ==========================================
   CLEANUP
========================================== */

onUnmounted(() => {
  sub?.unsubscribe()

  clearTimeout(timer)

  headerContext?.revert()
  footerContext?.revert()

  if (footerRef.value) {
    gsap.killTweensOf(
      footerRef.value.querySelectorAll('.cm-tab-icon')
    )
  }
})
</script>

<template>
  <ion-page class="mp cz-marketplace cm-market">

    <!-- =====================================
         PREMIUM MARKETPLACE HEADER
    ====================================== -->

    <ion-header
      class="ion-no-border cm-premium-header"
    >
      <ion-toolbar class="cm-premium-toolbar">

        <div
          ref="headerRef"
          class="cm-header-shell"
        >

          <!-- Decorative gradient elements -->

          <div
            class="cm-header-orb cm-orb-one"
            aria-hidden="true"
          />

          <div
            class="cm-header-orb cm-orb-two"
            aria-hidden="true"
          />

          <div
            class="cm-header-orb cm-orb-three"
            aria-hidden="true"
          />

          <div
            class="cm-header-pattern"
            aria-hidden="true"
          />

          <!-- Brand row -->

          <div class="cm-brand-row">

            <router-link
              to="/"
              class="cm-brand"
              aria-label="Chopinz home"
            >
              <img
                :src="logo"
                alt="Chopinz"
              />
            </router-link>

            <div class="cm-header-actions">

              <!-- Location selector -->

              <button
                type="button"
                class="cm-location-premium"
                :aria-expanded="locationOpen"
                aria-controls="cm-location-panel"
                @click="openLocation"
              >

                <span class="cm-location-pin">
                  <i class="fa-solid fa-location-dot" />
                </span>

                <span class="cm-location-copy">

                  <small>Shopping in</small>

                  <strong>
                    {{ city || 'Choose city' }}
                  </strong>

                </span>

                <i
                  class="fa-solid fa-chevron-down cm-location-chevron"
                  :class="{
                    rotated: locationOpen
                  }"
                />

              </button>

              <!-- Notifications -->

              <router-link
                to="/account/notifications"
                class="cm-notification-btn"
                aria-label="Notifications"
              >
                <i class="fa-regular fa-bell" />
              </router-link>

            </div>

          </div>

          <!-- Location dropdown -->

          <Transition name="cm-expand">

            <form
              v-if="locationOpen"
              id="cm-location-panel"
              class="cm-location-form"
              @submit.prevent="nearby"
              @keydown.esc="closeLocation"
            >

              <div class="cm-location-form-icon">
                <i class="fa-solid fa-location-crosshairs" />
              </div>

              <div class="cm-location-field">

                <label for="cm-city">
                  Your shopping location
                </label>

                <input
                  id="cm-city"
                  ref="locationInput"
                  v-model="cityDraft"
                  placeholder="Enter your city"
                  autocomplete="address-level2"
                  required
                />

              </div>

              <button
                type="submit"
                class="cm-location-apply"
              >
                Apply
                <i class="fa-solid fa-arrow-right" />
              </button>

            </form>

          </Transition>

          <!-- Premium search bar -->

          <form
            class="cm-search-premium"
            role="search"
            @submit.prevent="find"
          >

            <span class="cm-search-icon">
              <i class="fa-solid fa-magnifying-glass" />
            </span>

            <input
              v-model="search"
              type="search"
              enterkeyhint="search"
              autocomplete="off"
              aria-label="Search marketplace"
              placeholder="What are you looking for?"
            />

            <button
              v-if="search"
              type="button"
              class="cm-clear-search"
              aria-label="Clear search"
              @click="clearSearch"
            >
              <i class="fa-solid fa-xmark" />
            </button>

            <button
              type="submit"
              class="cm-search-submit"
              aria-label="Submit search"
            >
              <i class="fa-solid fa-arrow-right" />
            </button>

          </form>

          <!-- Header tagline -->

          <div class="cm-header-caption">

            <div class="cm-caption-left">

              <i class="fa-solid fa-bag-shopping" />

              <span>
                Discover local. Shop effortlessly.
              </span>

            </div>

            <span class="cm-caption-right">

              <i class="fa-solid fa-shield-halved" />

              Secure shopping

            </span>

          </div>

        </div>

      </ion-toolbar>

    </ion-header>

    <!-- =====================================
         MAIN PAGE CONTENT
    ====================================== -->

    <ion-content
      ref="content"
      class="cm-ion-content"
    >

      <ion-refresher
        slot="fixed"
        @ionRefresh="refresh"
      >

        <ion-refresher-content
          pulling-icon="chevron-down-outline"
          refreshing-spinner="crescent"
        />

      </ion-refresher>

      <main class="mp-shell mp-content cm-content">

        <router-view v-slot="{ Component }">

          <component
            :is="Component"
            :key="route.fullPath + revision"
          />

        </router-view>

      </main>

    </ion-content>

    <!-- =====================================
         PREMIUM BOTTOM NAVIGATION
    ====================================== -->

    <ion-footer
      class="ion-no-border cm-premium-footer"
    >

      <nav
        ref="footerRef"
        class="cm-premium-tabs"
        aria-label="Main navigation"
      >

        <router-link
          v-for="tab in tabs"
          :key="tab.path"
          :to="tab.path"
          class="cm-tab"
          :class="{
            selected: active(tab.path)
          }"
          :aria-current="
            active(tab.path)
              ? 'page'
              : undefined
          "
          @click="animateTab"
        >

          <span class="cm-tab-icon">

            <i
              :class="[
                'fa-solid',
                tab.icon
              ]"
            />

            <!-- Cart counter -->

            <b
              v-if="
                tab.path === '/cart' &&
                cart.count
              "
              class="cm-cart-count"
            >
              {{
                cart.count > 99
                  ? '99+'
                  : cart.count
              }}
            </b>

          </span>

          <span class="cm-tab-label">
            {{ tab.label }}
          </span>

          <Transition name="cm-indicator">

            <span
              v-if="active(tab.path)"
              class="cm-tab-indicator"
            />

          </Transition>

        </router-link>

      </nav>

    </ion-footer>

    <!-- Existing cart drawer -->

    <CartDrawer />

  </ion-page>
</template>

<style scoped>
/* ==========================================
   DESIGN VARIABLES
========================================== */

.cm-market {
  --cm-green: #00532d;
  --cm-green-dark: #00351e;
  --cm-green-light: #00b52d;
  --cm-text: #172b20;
  --cm-muted: #859289;
  --cm-background: #f6f8f6;
  --cm-border: #e8eee9;
}

/* ==========================================
   PREMIUM HEADER
========================================== */

.cm-premium-header {
  position: relative;
  z-index: 20;
  background: var(--cm-green-dark);
  box-shadow: 0 8px 28px rgba(0, 65, 35, 0.13);
}

.cm-premium-toolbar {
  --background: transparent;
  --border-width: 0;
  --padding-start: 0;
  --padding-end: 0;
  --padding-top: 0;
  --padding-bottom: 0;
  --min-height: 0;
}

.cm-header-shell {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  padding: 15px 18px 14px;

  background:
    radial-gradient(
      ellipse at 100% 0%,
      rgba(66, 209, 107, 0.24),
      transparent 55%
    ),
    linear-gradient(
      125deg,
      #00351e 0%,
      #00532d 42%,
      #087c43 100%
    );
}

/* ==========================================
   DECORATIVE GRADIENT ELEMENTS
========================================== */

.cm-header-orb {
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
  z-index: -1;
}

.cm-orb-one {
  width: 270px;
  height: 270px;
  top: -180px;
  right: -55px;

  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.cm-orb-two {
  width: 200px;
  height: 200px;
  bottom: -155px;
  left: -55px;

  background: rgba(0, 181, 45, 0.2);
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.cm-orb-three {
  width: 155px;
  height: 155px;
  top: -100px;
  right: 65px;

  border: 1px solid rgba(255, 255, 255, 0.08);
}

.cm-header-pattern {
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  opacity: 0.16;

  background-image: radial-gradient(
    rgba(255, 255, 255, 0.25) 0.7px,
    transparent 0.7px
  );

  background-size: 18px 18px;

  mask-image: linear-gradient(
    90deg,
    transparent,
    #000
  );
}

/* ==========================================
   BRAND ROW
========================================== */

.cm-brand-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 17px;
}

.cm-brand {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  text-decoration: none;
}

.cm-brand img {
  display: block;
  width: 118px;
  height: 40px;
  object-fit: contain;

  filter: brightness(0) invert(1);
}

.cm-header-actions {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

/* ==========================================
   LOCATION SELECTOR
========================================== */

.cm-location-premium {
  display: flex;
  align-items: center;
  gap: 8px;

  min-width: 0;
  min-height: 46px;

  padding: 8px 11px;

  border-radius: 15px;
  border: 1px solid rgba(255, 255, 255, 0.15);

  background: linear-gradient(
    135deg,
    rgba(255, 255, 255, 0.15),
    rgba(255, 255, 255, 0.07)
  );

  color: #fff;

  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);

  cursor: pointer;

  transition:
    background 0.25s ease,
    transform 0.25s ease,
    border-color 0.25s ease;
}

.cm-location-premium:hover {
  background: rgba(255, 255, 255, 0.18);
  border-color: rgba(255, 255, 255, 0.25);
}

.cm-location-premium:active {
  transform: scale(0.96);
}

.cm-location-pin {
  display: grid;
  place-items: center;

  color: #b0f4be;
  font-size: 17px;
}

.cm-location-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;

  min-width: 0;
}

.cm-location-copy small {
  font-size: 9px;
  line-height: 1;
  font-weight: 500;

  color: rgba(255, 255, 255, 0.65);

  white-space: nowrap;
}

.cm-location-copy strong {
  display: block;

  max-width: 95px;

  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;

  font-size: 12px;
  font-weight: 700;
  line-height: 1.2;

  color: #fff;
}

.cm-location-chevron {
  font-size: 9px;
  opacity: 0.65;

  transition: transform 0.3s ease;
}

.cm-location-chevron.rotated {
  transform: rotate(180deg);
}

/* ==========================================
   NOTIFICATIONS
========================================== */

.cm-notification-btn {
  position: relative;

  display: grid;
  place-items: center;
  flex-shrink: 0;

  width: 46px;
  height: 46px;

  border-radius: 15px;

  background: linear-gradient(
    135deg,
    rgba(255, 255, 255, 0.15),
    rgba(255, 255, 255, 0.07)
  );

  border: 1px solid rgba(255, 255, 255, 0.15);

  color: #fff;
  font-size: 19px;
  text-decoration: none;

  transition:
    transform 0.25s ease,
    background 0.25s ease;
}

.cm-notification-btn:hover {
  background: rgba(255, 255, 255, 0.2);
  color: #fff;
}

.cm-notification-btn:active {
  transform: scale(0.9);
}

/* ==========================================
   PREMIUM SEARCH FIELD
========================================== */

.cm-search-premium {
  display: flex;
  align-items: center;
  gap: 11px;

  width: 100%;
  min-height: 56px;

  padding: 6px 7px 6px 15px;

  background: #fff;

  border: 2px solid transparent;
  border-radius: 18px;

  box-shadow:
    0 5px 20px rgba(0, 30, 15, 0.12),
    0 1px 2px rgba(0, 0, 0, 0.03);

  transition:
    border-color 0.25s ease,
    box-shadow 0.25s ease;
}

.cm-search-premium:focus-within {
  border-color: #91e1a6;

  box-shadow:
    0 0 0 4px rgba(145, 225, 166, 0.18),
    0 6px 20px rgba(0, 30, 15, 0.12);
}

.cm-search-icon {
  display: flex;
  align-items: center;
  flex-shrink: 0;

  color: var(--cm-green);
  font-size: 18px;
}

.cm-search-premium input {
  flex: 1;

  min-width: 0;
  width: 100%;

  padding: 9px 0;

  border: 0;
  outline: none;

  background: transparent;

  color: var(--cm-text);

  font-family: inherit;
  font-size: 16px;
  font-weight: 500;

  box-shadow: none;

  appearance: none;
  -webkit-appearance: none;
}

.cm-search-premium input::placeholder {
  color: #89968d;
  font-size: 13px;
  font-weight: 400;
}

.cm-search-premium input::-webkit-search-cancel-button {
  display: none;
}

.cm-search-submit {
  display: grid;
  place-items: center;
  flex-shrink: 0;

  width: 40px;
  height: 40px;

  border: 0;
  border-radius: 12px;

  background: linear-gradient(
    135deg,
    #e9f8ed,
    #cdebd6
  );

  color: var(--cm-green);
  font-size: 15px;

  cursor: pointer;

  transition:
    transform 0.2s ease,
    background 0.25s ease,
    color 0.25s ease;
}

.cm-search-submit:hover {
  background: linear-gradient(
    135deg,
    #00532d,
    #078b42
  );

  color: #fff;
}

.cm-search-submit:active {
  transform: scale(0.9);
}

.cm-clear-search {
  display: grid;
  place-items: center;

  flex-shrink: 0;

  width: 25px;
  height: 30px;

  padding: 0;

  border: 0;
  background: transparent;

  color: #9aa69e;

  cursor: pointer;
}

/* ==========================================
   LOCATION DROPDOWN
========================================== */

.cm-location-form {
  display: flex;
  align-items: center;
  gap: 10px;

  padding: 11px;
  margin-bottom: 12px;

  background: rgba(255, 255, 255, 0.12);

  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 17px;

  color: #fff;
}

.cm-location-form-icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;

  width: 35px;
  height: 35px;

  border-radius: 10px;

  background: rgba(255, 255, 255, 0.12);

  color: #b0f4be;
  font-size: 15px;
}

.cm-location-field {
  display: flex;
  flex-direction: column;
  flex: 1;
  gap: 4px;

  min-width: 0;
}

.cm-location-field label {
  font-size: 10px;
  font-weight: 500;

  color: rgba(255, 255, 255, 0.65);
}

.cm-location-field input {
  width: 100%;
  min-width: 0;

  padding: 3px 0;

  border: 0;
  outline: none;

  background: transparent;

  color: #fff;

  font-family: inherit;
  font-size: 16px;

  box-shadow: none;
}

.cm-location-field input::placeholder {
  color: rgba(255, 255, 255, 0.55);
}

.cm-location-apply {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  gap: 7px;

  min-height: 38px;
  padding: 10px 13px;

  border: 0;
  border-radius: 11px;

  background: #fff;

  color: var(--cm-green);
  font-size: 12px;
  font-weight: 700;

  cursor: pointer;

  transition: transform 0.2s ease;
}

.cm-location-apply:active {
  transform: scale(0.95);
}

/* ==========================================
   HEADER CAPTION
========================================== */

.cm-header-caption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;

  margin-top: 12px;
  padding: 0 2px;

  font-size: 10px;
  font-weight: 400;

  color: rgba(255, 255, 255, 0.78);
}

.cm-caption-left,
.cm-caption-right {
  display: flex;
  align-items: center;
  gap: 6px;
}

.cm-caption-left i,
.cm-caption-right i {
  color: #a9efb9;
  font-size: 10px;
}

.cm-caption-right {
  font-size: 9px;
  white-space: nowrap;
}

/* ==========================================
   MAIN CONTENT
========================================== */

.cm-ion-content {
  --background: #f6f8f6;
}

.cm-content {
  min-height: 100%;
  padding-top: 16px;
  padding-bottom: 20px;
}

/* ==========================================
   PREMIUM BOTTOM NAVIGATION
========================================== */

.cm-premium-footer {
  position: relative;
  z-index: 20;

  background: #fff;

  border-top: 1px solid #eaf0eb;

  box-shadow:
    0 -5px 25px rgba(0, 50, 25, 0.05),
    0 -1px 4px rgba(0, 0, 0, 0.02);
}

.cm-premium-tabs {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  align-items: center;

  padding: 8px 10px 10px;

  padding-bottom: calc(
    10px + var(--ion-safe-area-bottom, env(safe-area-inset-bottom, 0px))
  );

  background: linear-gradient(
    180deg,
    #fff 0%,
    #fcfefc 100%
  );
}

.cm-tab {
  position: relative;

  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;

  min-width: 0;
  min-height: 59px;

  color: #87948b;

  text-decoration: none;

  -webkit-tap-highlight-color: transparent;

  transition: color 0.25s ease;
}

.cm-tab-icon {
  position: relative;

  display: grid;
  place-items: center;

  width: 49px;
  height: 35px;

  border-radius: 13px;

  font-size: 19px;

  transition:
    background 0.25s ease,
    color 0.25s ease,
    transform 0.3s cubic-bezier(
      0.2,
      0.8,
      0.2,
      1
    );
}

.cm-tab-label {
  font-size: 10px;
  line-height: 1.2;
  font-weight: 500;

  white-space: nowrap;
}

.cm-tab.selected {
  color: var(--cm-green);
}

.cm-tab.selected .cm-tab-icon {
  background: linear-gradient(
    135deg,
    #e9f8ed,
    #d4efdd
  );

  transform: translateY(-2px);

  box-shadow: 0 3px 8px rgba(0, 83, 45, 0.05);
}

.cm-tab.selected .cm-tab-label {
  font-weight: 700;
}

.cm-tab:hover {
  color: var(--cm-green);
}

.cm-tab:active .cm-tab-icon {
  transform: scale(0.88);
}

.cm-tab-indicator {
  position: absolute;
  bottom: -3px;

  width: 16px;
  height: 3px;

  border-radius: 20px;

  background: linear-gradient(
    90deg,
    #00532d,
    #00b52d
  );
}

/* ==========================================
   CART COUNTER
========================================== */

.cm-cart-count {
  position: absolute;
  top: -5px;
  right: -1px;

  display: grid;
  place-items: center;

  min-width: 18px;
  height: 18px;

  padding: 0 4px;

  border: 2px solid #fff;
  border-radius: 20px;

  background: linear-gradient(
    135deg,
    #008e35,
    #00532d
  );

  color: #fff;

  font-size: 9px;
  font-weight: 700;
  line-height: 1;
}

/* ==========================================
   TRANSITIONS
========================================== */

.cm-expand-enter-active,
.cm-expand-leave-active {
  transition:
    opacity 0.25s ease,
    transform 0.25s ease;
}

.cm-expand-enter-from,
.cm-expand-leave-to {
  opacity: 0;
  transform: translateY(-8px) scale(0.98);
}

.cm-indicator-enter-active,
.cm-indicator-leave-active {
  transition:
    opacity 0.25s ease,
    transform 0.25s ease;
}

.cm-indicator-enter-from,
.cm-indicator-leave-to {
  opacity: 0;
  transform: scaleX(0);
}

/* ==========================================
   ACCESSIBILITY
========================================== */

.cm-location-premium:focus-visible,
.cm-notification-btn:focus-visible,
.cm-search-submit:focus-visible,
.cm-location-apply:focus-visible,
.cm-clear-search:focus-visible,
.cm-tab:focus-visible {
  outline: 2px solid #79d99a;
  outline-offset: 3px;
}

/* ==========================================
   SMALL MOBILE DEVICES
========================================== */

@media (max-width: 380px) {
  .cm-header-shell {
    padding-left: 13px;
    padding-right: 13px;
  }

  .cm-brand-row {
    gap: 8px;
  }

  .cm-brand img {
    width: 100px;
    height: 36px;
  }

  .cm-header-actions {
    gap: 6px;
  }

  .cm-location-premium {
    gap: 5px;
    padding: 8px;
  }

  .cm-location-copy strong {
    max-width: 70px;
  }

  .cm-notification-btn {
    width: 42px;
    height: 44px;
  }

  .cm-search-premium input::placeholder {
    font-size: 12px;
  }

  .cm-caption-right {
    display: none;
  }

  .cm-tab-icon {
    width: 44px;
  }
}

@media (max-width: 320px) {
  .cm-brand img {
    width: 86px;
  }

  .cm-location-copy strong {
    max-width: 55px;
  }

  .cm-location-pin {
    font-size: 14px;
  }

  .cm-header-shell {
    padding-left: 10px;
    padding-right: 10px;
  }

  .cm-tab-label {
    font-size: 9px;
  }
}

/* ==========================================
   REDUCED MOTION
========================================== */

@media (prefers-reduced-motion: reduce) {
  .cm-header-shell *,
  .cm-premium-tabs * {
    transition: none !important;
    animation: none !important;
  }
}
</style>
