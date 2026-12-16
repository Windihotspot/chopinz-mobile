
<script setup lang="ts">
import {
  ref,
  watch,
  onMounted,
  onBeforeUnmount
} from 'vue'

import gsap from 'gsap'
import logo from '@/assets/logo.png'

const props = withDefaults(
  defineProps<{
    ready?: boolean
  }>(),
  {
    ready: false
  }
)

const emit = defineEmits<{
  (e: 'complete'): void
}>()

const root = ref<HTMLElement | null>(null)
const message = ref('Getting things ready...')

let context: gsap.Context | undefined
let shoppingTimeline: gsap.core.Timeline | undefined
let revealTimeline: gsap.core.Timeline | undefined

let mounted = false
let finishing = false
let reducedMotion = false

const items = [
  {
    icon: 'fa-burger',
    className: 'item-food',
    color: '#E58A15',
    background: '#FFF2D7'
  },
  {
    icon: 'fa-carrot',
    className: 'item-grocery',
    color: '#EA580C',
    background: '#FFEADB'
  },
  {
    icon: 'fa-bag-shopping',
    className: 'item-retail',
    color: '#00532D',
    background: '#D7F3DF'
  },
  {
    icon: 'fa-box',
    className: 'item-wholesale',
    color: '#A16207',
    background: '#F5E7D0'
  }
]

// ==========================================
// FINAL BRAND REVEAL
// ==========================================

function revealBrand() {
  if (finishing || !mounted || !root.value) return

  finishing = true

  if (reducedMotion) {
    emit('complete')
    return
  }

  shoppingTimeline?.pause()

  const select = gsap.utils.selector(root.value)

  const distance = window.innerWidth + 500

  revealTimeline = gsap.timeline({
    onComplete: () => {
      emit('complete')
    }
  })

  revealTimeline

    // Cart accelerates away
    .to(select('.cart-group'), {
      x: distance,
      rotation: 3,
      duration: 0.65,
      ease: 'power3.in'
    })

    // Hide loading elements
    .to(select('.shopping-scene'), {
      opacity: 0,
      duration: 0.25
    }, '-=0.3')

    .to(select('.loading-content'), {
      opacity: 0,
      y: 10,
      duration: 0.3
    }, '<')

    .to(select('.splash-footer'), {
      opacity: 0,
      duration: 0.25
    }, '<')

    // Reveal original Chopinz logo
    .set(select('.brand-reveal'), {
      visibility: 'visible'
    })

    .fromTo(
      select('.brand-reveal'),
      {
        opacity: 0,
        scale: 0.45,
        x: 0
      },
      {
        opacity: 1,
        scale: 1,
        duration: 0.8,
        ease: 'back.out(1.4)'
      }
    )

    // Slight logo zoom
    .to(select('.brand-reveal'), {
      scale: 1.08,
      duration: 0.45,
      ease: 'sine.inOut'
    })

    // Prepare for acceleration
    .to(select('.brand-reveal'), {
      x: -18,
      scale: 0.98,
      duration: 0.18,
      ease: 'power2.out'
    })

    // Zoom off to the RIGHT
    .to(select('.brand-reveal'), {
      x: distance,
      scale: 1.5,
      opacity: 0,
      duration: 0.75,
      ease: 'power4.in'
    })

    // Reveal application
    .to(root.value, {
      opacity: 0,
      duration: 0.4,
      ease: 'power2.inOut'
    }, '-=0.2')
}

// ==========================================
// SHOPPING CART ANIMATION
// ==========================================

onMounted(() => {
  mounted = true

  reducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches

  context = gsap.context(() => {
    if (reducedMotion) return

    gsap.set('.brand-reveal', {
      opacity: 0,
      visibility: 'hidden'
    })

    shoppingTimeline = gsap.timeline({
      repeat: -1,
      repeatDelay: 0.15,

      onRepeat: () => {
        if (props.ready) {
          revealBrand()
        }
      }
    })

    shoppingTimeline

      // Reset animation
      .set('.cart-group', {
        x: -window.innerWidth - 250,
        y: 0,
        rotation: 0,
        opacity: 1
      })

      .set('.shopping-item', {
        opacity: 0,
        y: -100,
        scale: 0.4
      })

      // Cart drives into view
      .to('.cart-group', {
        x: 0,
        duration: 0.85,
        ease: 'power3.out',

        onStart: () => {
          message.value = 'Getting things ready...'
        }
      })

      // Products drop into the cart
      .to('.shopping-item', {
        opacity: 1,
        y: 0,
        scale: 1,
        duration: 0.55,
        stagger: 0.22,
        ease: 'bounce.out',

        onStart: () => {
          message.value =
            'Bringing your favourites together...'
        }
      })

      // Cart suspension bounce
      .to('.cart-group', {
        y: 5,
        duration: 0.12,
        repeat: 3,
        yoyo: true,
        ease: 'sine.inOut'
      }, '-=0.75')

      // Prepare to drive away
      .to('.cart-group', {
        x: -15,
        rotation: -4,
        duration: 0.25,
        ease: 'power2.out'
      })

      // Drive off screen
      .to('.cart-group', {
        x: window.innerWidth + 300,
        rotation: 3,
        duration: 0.85,
        ease: 'power4.in',

        onStart: () => {
          message.value =
            'Good things are on the way...'
        }
      })

      // Check if the app is ready
      .call(() => {
        if (props.ready) {
          revealBrand()
        }
      })

    // Animated speed lines
    gsap.to('.speed-line', {
      scaleX: 0.55,
      opacity: 0.35,
      transformOrigin: 'right center',
      duration: 0.35,
      stagger: 0.12,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut'
    })

    // Loading progress bar
    gsap.fromTo(
      '.progress-fill',
      {
        xPercent: -110
      },
      {
        xPercent: 300,
        duration: 1.6,
        repeat: -1,
        ease: 'power1.inOut'
      }
    )

    // Ambient background
    gsap.to('.ambient-circle', {
      scale: 1.2,
      opacity: 0.5,
      duration: 2.5,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut'
    })

  }, root.value!)

  if (props.ready && reducedMotion) {
    revealBrand()
  }
})

// Finish the current shopping cycle
// before revealing the brand.

watch(
  () => props.ready,
  (ready) => {
    if (!ready || !mounted) return

    if (reducedMotion || !shoppingTimeline) {
      revealBrand()
    }
  }
)

onBeforeUnmount(() => {
  mounted = false

  shoppingTimeline?.kill()
  revealTimeline?.kill()
  context?.revert()
})
</script>

<template>
  <div
    ref="root"
    class="chopinz-splash"
    role="status"
    aria-label="Loading Chopinz"
  >
    <!-- Background -->
    <div class="ambient-circle circle-one"></div>
    <div class="ambient-circle circle-two"></div>

    <!-- Main shopping animation -->
    <div class="splash-content">

      <div class="shopping-scene">

        <div class="cart-shadow"></div>

        <div class="cart-group">

          <!-- Products -->
          <div
            v-for="item in items"
            :key="item.icon"
            :class="[
              'shopping-item',
              item.className
            ]"
            :style="{
              color: item.color,
              background: item.background
            }"
          >
            <i :class="['fa-solid', item.icon]"></i>
          </div>

          <!-- Chopinz cart -->
          <svg
            class="chopinz-cart"
            viewBox="0 0 260 180"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="cartGradient">
                <stop
                  offset="0%"
                  stop-color="#00B52D"
                />
                <stop
                  offset="65%"
                  stop-color="#00532D"
                />
              </linearGradient>
            </defs>

            <!-- Speed lines -->
            <path
              class="speed-line"
              d="M12 62 H73"
              stroke="#00B52D"
              stroke-width="15"
              stroke-linecap="round"
            />

            <path
              class="speed-line"
              d="M30 88 H92"
              stroke="#00B52D"
              stroke-width="15"
              stroke-linecap="round"
            />

            <!-- Cart body -->
            <path
              d="M64 26
                 L96 32
                 Q110 34 116 49
                 L141 111
                 Q145 122 160 120
                 L207 113
                 Q222 110 228 96
                 L241 54"
              fill="none"
              stroke="#00532D"
              stroke-width="19"
              stroke-linecap="round"
              stroke-linejoin="round"
            />

            <!-- Basket upper edge -->
            <path
              d="M145 54 H241"
              fill="none"
              stroke="url(#cartGradient)"
              stroke-width="17"
              stroke-linecap="round"
            />

            <!-- Wheels -->
            <circle
              cx="151"
              cy="151"
              r="17"
              fill="#00532D"
            />

            <circle
              cx="211"
              cy="151"
              r="17"
              fill="#00532D"
            />

          </svg>
        </div>
      </div>

      <!-- Loading indicator -->
      <div class="loading-content">

        <div class="loading-track">
          <div class="progress-fill"></div>
        </div>

        <Transition name="message" mode="out-in">
          <p
            :key="message"
            class="loading-message"
          >
            {{ message }}
          </p>
        </Transition>

      </div>
    </div>

    <!-- Final full logo reveal -->
    <div class="brand-reveal">
      <img
        :src="logo"
        alt="Chopinz"
        class="final-logo"
      />
    </div>

    <!-- Footer -->
    <div class="splash-footer">
      <span>Food</span>
      <span class="separator"></span>
      <span>Grocery</span>
      <span class="separator"></span>
      <span>Retail</span>
      <span class="separator"></span>
      <span>Wholesale</span>
    </div>
  </div>
</template>

<style scoped>
.chopinz-splash {
  position: fixed;
  inset: 0;
  z-index: 99999;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  isolation: isolate;
  background: radial-gradient(
    ellipse at center,
    #ffffff 10%,
    #f5fcf7 55%,
    #eaf8ef 100%
  );
}

.splash-content {
  position: relative;
  width: 100%;
  max-width: 460px;
  padding: 24px;
  text-align: center;
  z-index: 2;
}

.ambient-circle {
  position: absolute;
  width: 320px;
  height: 320px;
  border-radius: 50%;
  background: #d2f1dc;
  filter: blur(100px);
  opacity: 0.35;
  pointer-events: none;
}

.circle-one {
  top: -120px;
  right: -100px;
}

.circle-two {
  bottom: -120px;
  left: -100px;
}

/* Shopping animation */

.shopping-scene {
  position: relative;
  width: 300px;
  height: 240px;
  margin: 0 auto 15px;
}

.cart-group {
  position: absolute;
  width: 240px;
  height: 165px;
  bottom: 25px;
  left: 20px;
  transform-origin: center bottom;
  will-change: transform;
}

.chopinz-cart {
  position: relative;
  width: 100%;
  height: 100%;
  z-index: 3;
  overflow: visible;
}

.cart-shadow {
  position: absolute;
  width: 155px;
  height: 10px;
  border-radius: 50%;
  background: rgba(0, 83, 45, 0.12);
  filter: blur(5px);
  bottom: 20px;
  left: 85px;
}

/* Shopping products */

.shopping-item {
  position: absolute;
  width: 44px;
  height: 44px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
  box-shadow: 0 5px 14px rgba(0, 0, 0, 0.06);
  z-index: 2;
  will-change: transform, opacity;
}

.item-food {
  left: 125px;
  top: 5px;
  rotate: -12deg;
}

.item-grocery {
  left: 160px;
  top: -12px;
  rotate: 12deg;
}

.item-retail {
  left: 185px;
  top: 14px;
  rotate: 8deg;
}

.item-wholesale {
  left: 148px;
  top: 30px;
  rotate: -6deg;
}

/* Loading bar */

.loading-content {
  position: relative;
  margin-top: 5px;
}

.loading-track {
  width: 150px;
  height: 4px;
  border-radius: 20px;
  background: #dceee2;
  overflow: hidden;
  margin: auto;
}

.progress-fill {
  width: 45%;
  height: 100%;
  border-radius: 20px;
  background: linear-gradient(
    90deg,
    #00532d,
    #00b52d
  );
}

.loading-message {
  color: #718678;
  font-size: 12px;
  font-weight: 500;
  margin-top: 15px;
  min-height: 22px;
}

/* Final brand reveal */

.brand-reveal {
  position: absolute;
  inset: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: center;
  visibility: hidden;
  opacity: 0;
  pointer-events: none;
  transform-origin: center center;
  will-change: transform, opacity;
}

.final-logo {
  display: block;
  width: clamp(230px, 65vw, 420px);
  max-width: 85%;
  height: auto;
  object-fit: contain;
  mix-blend-mode: multiply;
  user-select: none;
  -webkit-user-drag: none;
}

/* Footer */

.splash-footer {
  position: absolute;
  bottom: max(
    30px,
    env(safe-area-inset-bottom)
  );
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: #688372;
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 1px;
  z-index: 2;
}

.separator {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #00b52d;
}

/* Message transition */

.message-enter-active,
.message-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.message-enter-from {
  opacity: 0;
  transform: translateY(5px);
}

.message-leave-to {
  opacity: 0;
  transform: translateY(-5px);
}

/* Responsive */

@media (max-width: 480px) {
  .shopping-scene {
    transform: scale(0.85);
    margin-bottom: -10px;
  }

  .splash-footer {
    font-size: 9px;
    gap: 7px;
    letter-spacing: 0.7px;
  }

  .loading-message {
    font-size: 11px;
  }

  .final-logo {
    width: 75vw;
    max-width: 340px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .message-enter-active,
  .message-leave-active {
    transition: none;
  }
}
</style>
