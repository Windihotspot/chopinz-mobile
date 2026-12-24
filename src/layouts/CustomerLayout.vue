
<script setup lang="ts">
import {
  ref,
  computed,
  watch,
  nextTick,
  onMounted,
  onBeforeUnmount
} from 'vue'

import { useRoute } from 'vue-router'
import gsap from 'gsap'

const route = useRoute()

const root = ref<HTMLElement | null>(null)
const navigation = ref<HTMLElement | null>(null)
const pageBody = ref<HTMLElement | null>(null)

let entranceContext: gsap.Context | undefined
let pageContext: gsap.Context | undefined
let disposed = false

/* ==========================================
   ACCOUNT NAVIGATION
========================================== */

const links = [
  {
    path: 'profile',
    label: 'Profile',
    title: 'My profile',
    icon: 'fa-user',
    description: 'Manage your personal information'
  },
  {
    path: 'orders',
    label: 'Orders',
    title: 'My orders',
    icon: 'fa-receipt',
    description: 'Track and manage your purchases'
  },
  {
    path: 'wallet',
    label: 'Wallet',
    title: 'My wallet',
    icon: 'fa-wallet',
    description: 'Manage your balance and transactions'
  },
  {
    path: 'addresses',
    label: 'Addresses',
    title: 'My addresses',
    icon: 'fa-location-dot',
    description: 'Manage your delivery locations'
  },
  {
    path: 'wishlist',
    label: 'Wishlist',
    title: 'My wishlist',
    icon: 'fa-heart',
    description: 'Keep your favourite products close'
  },
  {
    path: 'recently-viewed',
    label: 'Recent',
    title: 'Recently viewed',
    icon: 'fa-clock-rotate-left',
    description: 'Rediscover products you have explored'
  },
  {
    path: 'notifications',
    label: 'Alerts',
    title: 'Notifications',
    icon: 'fa-bell',
    description: 'Stay updated with your activity'
  }
]

function isActive(path: string) {
  const target = `/account/${path}`

  return (
    route.path === target ||
    route.path.startsWith(`${target}/`) ||
    (
      route.path === '/account' &&
      path === 'profile'
    )
  )
}

const activeLink = computed(() =>
  links.find(link => isActive(link.path)) ||
  links[0]
)

const activeIndex = computed(() =>
  links.findIndex(
    link => link.path === activeLink.value.path
  )
)

/* ==========================================
   ANIMATION HELPERS
========================================== */

function reducedMotion() {
  return window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches
}

function animateEntrance() {
  if (
    disposed ||
    !root.value ||
    reducedMotion()
  ) return

  entranceContext?.revert()

  entranceContext = gsap.context(() => {
    const timeline = gsap.timeline({
      defaults: {
        ease: 'power3.out'
      }
    })

    timeline.from('.ca-hero-copy > *', {
      opacity: 0,
      y: 18,
      duration: 0.55,
      stagger: 0.09,
      clearProps: 'opacity,transform'
    })

    .from(
      '.ca-avatar',
      {
        opacity: 0,
        scale: 0.65,
        rotation: -12,
        duration: 0.65,
        ease: 'back.out(1.5)',
        clearProps: 'opacity,transform'
      },
      '-=0.45'
    )

    .from(
      '.ca-hero-footer',
      {
        opacity: 0,
        y: 8,
        duration: 0.4,
        clearProps: 'opacity,transform'
      },
      '-=0.3'
    )

    .from(
      '.ca-navigation-heading',
      {
        opacity: 0,
        y: 10,
        duration: 0.35,
        clearProps: 'opacity,transform'
      },
      '-=0.2'
    )

    .from(
      '.ca-nav-item',
      {
        opacity: 0,
        y: 16,
        scale: 0.94,
        duration: 0.45,
        stagger: 0.045,
        clearProps: 'opacity,transform'
      },
      '-=0.2'
    )
  }, root.value)
}

/* ==========================================
   ACCOUNT PAGE TRANSITIONS
========================================== */

function animatePage() {
  if (
    disposed ||
    !pageBody.value ||
    reducedMotion()
  ) return

  pageContext?.revert()

  pageContext = gsap.context(() => {
    gsap.from('.ca-page-content', {
      opacity: 0,
      y: 18,
      scale: 0.99,
      duration: 0.45,
      ease: 'power3.out',
      clearProps: 'opacity,transform'
    })
  }, pageBody.value)
}

/* ==========================================
   ACTIVE NAVIGATION SCROLL
========================================== */

function scrollToActive() {
  if (!navigation.value) return

  const element =
    navigation.value.querySelector<HTMLElement>(
      '.ca-nav-item.is-active'
    )

  if (!element) return

  const container = navigation.value

  const target =
    element.getBoundingClientRect().left -
    container.getBoundingClientRect().left +
    container.scrollLeft -
    container.clientWidth / 2 +
    element.offsetWidth / 2

  container.scrollTo({
    left: target,
    behavior: reducedMotion()
      ? 'instant'
      : 'smooth'
  })
}

function scrollNavigation(direction: number) {
  navigation.value?.scrollBy({
    left: direction * 210,
    behavior: reducedMotion()
      ? 'instant'
      : 'smooth'
  })
}

/* ==========================================
   TAB PRESS MICRO-INTERACTION
========================================== */

function animateTab(event: PointerEvent) {
  if (reducedMotion()) return

  gsap.fromTo(
    event.currentTarget as HTMLElement,
    {
      scale: 0.93
    },
    {
      scale: 1,
      duration: 0.4,
      ease: 'back.out(1.8)',
      overwrite: true,
      clearProps: 'transform'
    }
  )
}

/* ==========================================
   ROUTE WATCHER
========================================== */

watch(
  () => route.path,
  async () => {
    pageContext?.revert()

    await nextTick()

    if (disposed) return

    scrollToActive()
    animatePage()
  }
)

/* ==========================================
   LIFECYCLE
========================================== */

onMounted(async () => {
  await nextTick()

  if (disposed) return

  animateEntrance()
  animatePage()
  scrollToActive()
})

onBeforeUnmount(() => {
  disposed = true

  entranceContext?.revert()
  pageContext?.revert()

  if (root.value) {
    gsap.killTweensOf(
      root.value.querySelectorAll('*')
    )
  }
})
</script>

<template>
  <section
    ref="root"
    class="ca-account"
  >

    <!-- =====================================
         PREMIUM ACCOUNT HEADER
    ====================================== -->

    

    <!-- =====================================
         ACCOUNT NAVIGATION
    ====================================== -->

    <div class="ca-navigation">

      <div class="ca-navigation-heading">

        <span class="ca-section-label">
          MANAGE ACCOUNT
        </span>

        <div class="ca-navigation-controls">

          <button
            type="button"
            aria-label="Scroll navigation left"
            @click="scrollNavigation(-1)"
          >
            <i class="fa-solid fa-chevron-left" />
          </button>

          <button
            type="button"
            aria-label="Scroll navigation right"
            @click="scrollNavigation(1)"
          >
            <i class="fa-solid fa-chevron-right" />
          </button>

        </div>

      </div>

      <nav
        ref="navigation"
        class="ca-nav-track"
        aria-label="Customer account navigation"
      >

        <router-link
          v-for="item in links"
          :key="item.path"
          :to="`/account/${item.path}`"
          class="ca-nav-item"
          :class="{
            'is-active': isActive(item.path)
          }"
          :aria-current="
            isActive(item.path)
              ? 'page'
              : undefined
          "
          :aria-label="item.title"
          @pointerdown="animateTab"
        >

          <span class="ca-nav-icon">

            <i
              :class="[
                'fa-solid',
                item.icon
              ]"
            />

          </span>

          <span class="ca-nav-label">
            {{ item.label }}
          </span>

          <span
            v-if="isActive(item.path)"
            class="ca-nav-indicator"
          />

        </router-link>

      </nav>

      <!-- Navigation position indicator -->

      <div
        class="ca-navigation-position"
        aria-hidden="true"
      >

        <span
          v-for="(_, index) in links"
          :key="index"
          :class="{
            active: index === activeIndex
          }"
        />

      </div>

    </div>

    <!-- =====================================
         ACTIVE ACCOUNT SECTION
    ====================================== -->

    <div
      ref="pageBody"
      class="ca-body"
    >

      <div class="ca-page-content">

        <router-view
          v-slot="{ Component }"
        >

          <component
            :is="Component"
            :key="route.path"
          />

        </router-view>

      </div>

    </div>

    <!-- =====================================
         ACCOUNT FOOTER
    ====================================== -->

    <footer class="ca-footer">

      <div class="ca-footer-icon">
        <i class="fa-solid fa-shield-halved" />
      </div>

      <div>

        <strong>Your personal space</strong>

        <p>
          Manage your Chopinz account with ease.
        </p>

      </div>

    </footer>

  </section>
</template>

<style scoped>
/* ==========================================
   DESIGN SYSTEM
========================================== */

.ca-account {
  --ca-primary: #00532d;
  --ca-deep: #003b22;
  --ca-emerald: #087640;
  --ca-text: #183126;
  --ca-muted: #718278;
  --ca-border: #e1e9e3;
  --ca-soft: #edf5ee;

  display: flex;
  flex-direction: column;
  gap: 17px;

  width: 100%;
  min-width: 0;

  padding-bottom: 24px;
}

.ca-account,
.ca-account * {
  box-sizing: border-box;
}

/* ==========================================
   ACCOUNT HERO
========================================== */

.ca-hero {
  position: relative;
  isolation: isolate;

  overflow: hidden;

  padding: 23px 20px 17px;

  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 23px;

  background: linear-gradient(
    125deg,
    #003b22 0%,
    #00532d 48%,
    #087640 100%
  );

  color: #fff;

  box-shadow:
    0 9px 25px rgba(0, 83, 45, 0.13);
}

/* ==========================================
   DECORATIVE BACKGROUND
========================================== */

.ca-orb {
  position: absolute;
  z-index: -1;

  border-radius: 50%;

  pointer-events: none;
}

.ca-orb-one {
  top: -125px;
  right: -65px;

  width: 250px;
  height: 250px;

  background: rgba(255, 255, 255, 0.055);
}

.ca-orb-two {
  top: -100px;
  right: -90px;

  width: 280px;
  height: 280px;

  border: 1px solid rgba(255, 255, 255, 0.1);
}

.ca-orb-three {
  bottom: -135px;
  left: -70px;

  width: 220px;
  height: 220px;

  background: rgba(255, 255, 255, 0.035);
}

/* ==========================================
   HERO CONTENT
========================================== */

.ca-hero-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;

  padding-bottom: 23px;
}

.ca-hero-copy {
  flex: 1;
  min-width: 0;
}

.ca-eyebrow {
  display: block;

  margin-bottom: 10px;

  color: #b9d9c4;

  font-size: 10px;
  font-weight: 650;
  letter-spacing: 1.8px;
}

.ca-hero h1 {
  margin: 0 0 9px;

  color: #fff;

  font-size: clamp(29px, 7vw, 38px);
  font-weight: 800;
  line-height: 1.12;
  letter-spacing: -1.6px;
}

.ca-hero h1 span {
  color: #a4d9b4;
}

.ca-hero-copy p {
  max-width: 240px;

  margin: 0;

  color: rgba(255, 255, 255, 0.73);

  font-size: 12px;
  line-height: 1.7;
}

/* ==========================================
   ACCOUNT AVATAR
========================================== */

.ca-avatar {
  position: relative;

  display: grid;
  place-items: center;

  flex-shrink: 0;

  width: 72px;
  height: 72px;

  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 23px;

  background: linear-gradient(
    145deg,
    rgba(255, 255, 255, 0.19),
    rgba(255, 255, 255, 0.07)
  );

  backdrop-filter: blur(12px);

  color: #fff;
  font-size: 29px;

  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

.ca-avatar-accent {
  position: absolute;

  right: -4px;
  bottom: -4px;

  display: grid;
  place-items: center;

  width: 25px;
  height: 25px;

  border: 2px solid #08603a;
  border-radius: 9px;

  background: #e0f0e4;

  color: var(--ca-primary);
  font-size: 10px;
}

/* ==========================================
   HERO FOOTER
========================================== */

.ca-hero-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;

  padding-top: 15px;

  border-top: 1px solid rgba(255, 255, 255, 0.13);
}

.ca-hero-message,
.ca-hero-secure {
  display: flex;
  align-items: center;
  gap: 7px;

  color: #c5e0ce;

  font-size: 10px;
  font-weight: 500;
}

.ca-hero-message i,
.ca-hero-secure i {
  color: #a8d9b7;

  font-size: 12px;
}

/* ==========================================
   NAVIGATION CONTAINER
========================================== */

.ca-navigation {
  display: flex;
  flex-direction: column;
  gap: 13px;

  min-width: 0;

  padding: 15px 12px 12px;

  border: 1px solid var(--ca-border);
  border-radius: 21px;

  background: #fff;

  box-shadow:
    0 4px 16px rgba(0, 40, 20, 0.025);
}

.ca-navigation-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;

  padding: 0 3px;
}

.ca-section-label {
  color: #829087;

  font-size: 9px;
  font-weight: 700;
  letter-spacing: 1.5px;
}

/* ==========================================
   NAVIGATION ARROWS
========================================== */

.ca-navigation-controls {
  display: flex;
  align-items: center;
  gap: 5px;
}

.ca-navigation-controls button {
  display: grid;
  place-items: center;

  width: 28px;
  height: 28px;

  padding: 0;

  border: 1px solid #e4ebe5;
  border-radius: 9px;

  background: #f7faf7;

  color: var(--ca-primary);
  font-size: 10px;

  cursor: pointer;

  transition:
    background 0.2s ease,
    color 0.2s ease;
}

.ca-navigation-controls button:hover {
  background: var(--ca-primary);

  color: #fff;
}

/* ==========================================
   HORIZONTAL NAVIGATION
========================================== */

.ca-nav-track {
  display: flex;
  align-items: stretch;
  gap: 8px;

  width: 100%;
  min-width: 0;

  padding: 2px 2px 5px;

  overflow-x: auto;
  overflow-y: hidden;

  overscroll-behavior-x: contain;

  scrollbar-width: none;

  -webkit-overflow-scrolling: touch;
}

.ca-nav-track::-webkit-scrollbar {
  display: none;
}

/* ==========================================
   NAVIGATION ITEMS
========================================== */

.ca-nav-item {
  position: relative;

  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 9px;

  flex: 1 0 74px;

  min-width: 74px;
  min-height: 83px;

  padding: 12px 8px 14px;

  border: 1px solid #edf1ed;
  border-radius: 16px;

  background: #f6f9f6;

  color: #71877a;

  text-decoration: none;

  -webkit-tap-highlight-color: transparent;

  transition:
    background 0.25s ease,
    color 0.25s ease,
    border-color 0.25s ease,
    box-shadow 0.25s ease;
}

.ca-nav-icon {
  display: grid;
  place-items: center;

  width: 29px;
  height: 29px;

  font-size: 19px;

  transition: transform 0.25s ease;
}

.ca-nav-label {
  font-size: 10px;
  font-weight: 600;
  line-height: 1.3;

  white-space: nowrap;
}

.ca-nav-item:hover {
  border-color: #cbded0;

  background: #edf5ee;

  color: var(--ca-primary);
}

.ca-nav-item:hover .ca-nav-icon {
  transform: translateY(-2px);
}

/* ==========================================
   ACTIVE NAVIGATION
========================================== */

.ca-nav-item.is-active {
  border-color: var(--ca-primary);

  background: linear-gradient(
    145deg,
    #004426,
    #00532d 55%,
    #08713f
  );

  color: #fff;

  box-shadow:
    0 4px 11px rgba(0, 83, 45, 0.15);
}

.ca-nav-item.is-active .ca-nav-label {
  font-weight: 700;
}

.ca-nav-item.is-active .ca-nav-icon {
  color: #fff;

  transform: translateY(-1px);
}

.ca-nav-indicator {
  position: absolute;

  bottom: 6px;
  left: 50%;

  width: 13px;
  height: 3px;

  border-radius: 5px;

  background: #b6e1c2;

  transform: translateX(-50%);
}

/* ==========================================
   POSITION INDICATORS
========================================== */

.ca-navigation-position {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
}

.ca-navigation-position span {
  width: 5px;
  height: 5px;

  border-radius: 10px;

  background: #dce6de;

  transition:
    width 0.25s ease,
    background 0.25s ease;
}

.ca-navigation-position span.active {
  width: 17px;

  background: var(--ca-primary);
}

/* ==========================================
   ACCOUNT PAGE CONTENT
========================================== */

.ca-body {
  position: relative;

  width: 100%;
  min-width: 0;
}

.ca-page-content {
  width: 100%;
  min-width: 0;
}

/* Existing child components retain their
   own styling and functionality. */

.ca-page-content :deep(.mp-panel) {
  border-color: var(--ca-border);
  border-radius: 20px;

  background: #fff;

  box-shadow:
    0 4px 15px rgba(0, 40, 20, 0.025);
}

/* ==========================================
   ACCOUNT FOOTER
========================================== */

.ca-footer {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 11px;

  padding: 17px 10px;

  color: var(--ca-muted);
}

.ca-footer-icon {
  display: grid;
  place-items: center;

  flex-shrink: 0;

  width: 36px;
  height: 36px;

  border: 1px solid #e0eae2;
  border-radius: 12px;

  background: #edf5ee;

  color: #699478;
  font-size: 15px;
}

.ca-footer strong {
  display: block;

  color: #698474;

  font-size: 11px;
  font-weight: 650;
}

.ca-footer p {
  margin: 4px 0 0;

  color: #91a097;

  font-size: 10px;
  line-height: 1.5;
}

/* ==========================================
   ACCESSIBILITY
========================================== */

.ca-account a:focus-visible,
.ca-account button:focus-visible {
  outline: 2px solid #6ea581;
  outline-offset: 3px;
}

/* ==========================================
   SMALL MOBILE DEVICES
========================================== */

@media (max-width: 360px) {
  .ca-account {
    gap: 13px;
  }

  .ca-hero {
    padding: 19px 15px 14px;
  }

  .ca-hero-main {
    gap: 10px;
  }

  .ca-avatar {
    width: 61px;
    height: 61px;

    border-radius: 19px;

    font-size: 24px;
  }

  .ca-hero-copy p {
    font-size: 11px;
  }

  .ca-nav-item {
    flex-basis: 68px;

    min-width: 68px;
    min-height: 77px;
  }

  .ca-nav-icon {
    font-size: 17px;
  }

  .ca-navigation {
    padding: 12px 9px 10px;
  }
}

/* ==========================================
   TABLET AND DESKTOP
========================================== */

@media (min-width: 768px) {
  .ca-hero {
    padding: 28px 25px 20px;
  }

  .ca-nav-item {
    min-height: 94px;
  }

  .ca-nav-icon {
    font-size: 22px;
  }

  .ca-nav-label {
    font-size: 12px;
  }
}

/* ==========================================
   REDUCED MOTION
========================================== */

@media (prefers-reduced-motion: reduce) {
  .ca-account *,
  .ca-account *::before,
  .ca-account *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}
</style>
