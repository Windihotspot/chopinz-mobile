
<script setup lang="ts">
import {
  ref,
  computed,
  watch,
  nextTick,
  onMounted,
  onBeforeUnmount
} from 'vue'

import gsap from 'gsap'

import { useMarketplaceCart } from '@/stores/cart'
import { money, media } from '@/services/marketplace'

/* ==========================================
   STATE
========================================== */

const cart = useMarketplaceCart()

const root = ref<HTMLElement | null>(null)
const summaryRef = ref<HTMLElement | null>(null)
const totalRef = ref<HTMLElement | null>(null)

const updatingLine = ref<string | null>(null)
const removingLine = ref<string | null>(null)

let entranceContext: gsap.Context | undefined
let totalTween: gsap.core.Tween | undefined
let disposed = false

const displayedSubtotal = ref(
  Number(cart.subtotal || 0)
)

/* ==========================================
   CART HELPERS
========================================== */

function lineKey(line: any) {
  return String(
    line.id ||
    JSON.stringify([
      line.variant_id,
      line.location_id,
      (line.modifiers || []).map((m: any) =>
        m.id || m.name
      ).sort()
    ])
  )
}

function lineOptions(line: any) {
  return Object.values(
    line.variant?.options || {}
  )
    .filter(Boolean)
    .join(' / ')
}

function lineModifiers(line: any) {
  return (line.modifiers || [])
    .map((modifier: any) => modifier.name)
    .filter(Boolean)
    .join(', ')
}

/* ==========================================
   GROUP ITEMS BY STORE
========================================== */

const groups = computed(() => {
  const map = new Map<
    string,
    {
      key: string
      name: string
      lines: any[]
      count: number
      subtotal: number
    }
  >()

  for (const line of cart.items) {
    const name =
      line.product?.store_name ||
      'Unavailable items'

    const key = String(
      line.product?.store_id ||
      line.product?.store_slug ||
      name
    )

    if (!map.has(key)) {
      map.set(key, {
        key,
        name,
        lines: [],
        count: 0,
        subtotal: 0
      })
    }

    const group = map.get(key)!

    group.lines.push(line)

    group.count += Number(
      line.quantity || 0
    )

    group.subtotal += Number(
      line.line_total_kobo || 0
    )
  }

  return Array.from(map.values())
})

const storeCount = computed(
  () => groups.value.length
)

const isEmpty = computed(
  () => cart.items.length === 0
)

const invalidItems = computed(() =>
  cart.items.filter(
    (line: any) => line.valid === false
  )
)

const basketInvalid = computed(() =>
  invalidItems.value.length > 0 ||
  cart.server?.valid === false ||
  cart.server?.checkout_ready === false
)

const canCheckout = computed(() =>
  !isEmpty.value &&
  !cart.busy &&
  !cart.error &&
  !basketInvalid.value &&
  !updatingLine.value &&
  !removingLine.value
)

const itemLabel = computed(() =>
  cart.count === 1 ? 'item' : 'items'
)

const storeLabel = computed(() =>
  storeCount.value === 1
    ? 'store'
    : 'stores'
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

    timeline.from('.cb-heading-copy > *', {
      opacity: 0,
      y: 15,
      duration: 0.5,
      stagger: 0.08,
      clearProps: 'opacity,transform'
    })

    .from(
      '.cb-heading-icon',
      {
        opacity: 0,
        scale: 0.65,
        rotation: -12,
        duration: 0.65,
        ease: 'back.out(1.5)',
        clearProps: 'opacity,transform'
      },
      '-=0.35'
    )

    .from(
      '.cb-status',
      {
        opacity: 0,
        y: 10,
        duration: 0.4,
        clearProps: 'opacity,transform'
      },
      '-=0.3'
    )

    const cards =
      gsap.utils.toArray<HTMLElement>(
        '.cb-store-card'
      )

    if (cards.length) {
      timeline.from(
        cards,
        {
          opacity: 0,
          y: 25,
          scale: 0.98,
          duration: 0.55,
          stagger: 0.1,
          clearProps: 'opacity,transform'
        },
        '-=0.2'
      )
    }

    if (summaryRef.value) {
      timeline.from(
        summaryRef.value,
        {
          opacity: 0,
          y: 22,
          duration: 0.55,
          clearProps: 'opacity,transform'
        },
        '-=0.3'
      )
    }

    const empty =
      root.value?.querySelector('.cb-empty')

    if (empty) {
      timeline.from(
        empty,
        {
          opacity: 0,
          y: 20,
          duration: 0.5,
          clearProps: 'opacity,transform'
        },
        '-=0.2'
      )
    }
  }, root.value)
}

function animatePress(event: PointerEvent) {
  if (reducedMotion()) return

  const target =
    event.currentTarget as HTMLElement

  if (
    target instanceof HTMLButtonElement &&
    target.disabled
  ) return

  gsap.fromTo(
    target,
    { scale: 0.88 },
    {
      scale: 1,
      duration: 0.4,
      ease: 'back.out(2)',
      overwrite: true,
      clearProps: 'transform'
    }
  )
}

/* ==========================================
   ANIMATED SUBTOTAL
========================================== */

watch(
  () => cart.subtotal,
  (value) => {
    const next = Number(value || 0)

    totalTween?.kill()

    if (reducedMotion()) {
      displayedSubtotal.value = next
      return
    }

    const counter = {
      value: displayedSubtotal.value
    }

    totalTween = gsap.to(counter, {
      value: next,
      duration: 0.5,
      ease: 'power2.out',

      onUpdate: () => {
        displayedSubtotal.value =
          Math.round(counter.value)
      },

      onComplete: () => {
        displayedSubtotal.value = next
      }
    })

    if (totalRef.value) {
      gsap.fromTo(
        totalRef.value,
        { scale: 0.95 },
        {
          scale: 1,
          duration: 0.45,
          ease: 'back.out(1.7)',
          overwrite: true,
          clearProps: 'transform'
        }
      )
    }
  }
)

/* ==========================================
   UPDATE QUANTITY
========================================== */

async function change(
  line: any,
  quantity: number
) {
  if (
    cart.busy ||
    updatingLine.value ||
    removingLine.value
  ) return

  const next = Math.max(
    0,
    Math.floor(quantity)
  )

  if (next === line.quantity) return

  if (next === 0) {
    await removeLine(line)
    return
  }

  const key = lineKey(line)

  updatingLine.value = key

  try {
    await cart.change(line, next)

    await nextTick()

    if (disposed || reducedMotion()) return

    const element = Array.from(
      root.value?.querySelectorAll<HTMLElement>(
        '[data-cart-line]'
      ) || []
    ).find(
      (item) => item.dataset.cartLine === key
    )

    const quantityElement =
      element?.querySelector('.cb-quantity-value')

    if (quantityElement) {
      gsap.fromTo(
        quantityElement,
        {
          scale: 0.7,
          opacity: 0.5
        },
        {
          scale: 1,
          opacity: 1,
          duration: 0.4,
          ease: 'back.out(1.7)',
          clearProps: 'opacity,transform'
        }
      )
    }
  } catch (error) {
    console.error(
      '[CART QUANTITY]',
      error
    )
  } finally {
    updatingLine.value = null
  }
}

/* ==========================================
   REMOVE ITEM
========================================== */

async function removeLine(line: any) {
  if (
    cart.busy ||
    removingLine.value ||
    updatingLine.value
  ) return

  const key = lineKey(line)

  removingLine.value = key

  try {
    await cart.change(line, 0)
  } catch (error) {
    console.error(
      '[CART REMOVE]',
      error
    )
  } finally {
    removingLine.value = null
  }
}

/* ==========================================
   TRANSITION GROUP ANIMATIONS
========================================== */

function beforeLeave(element: Element) {
  if (reducedMotion()) return

  const el = element as HTMLElement

  el.style.height =
    `${el.offsetHeight}px`

  el.style.overflow = 'hidden'
}

function leave(
  element: Element,
  done: () => void
) {
  if (reducedMotion()) {
    done()
    return
  }

  gsap.to(element, {
    opacity: 0,
    x: 30,
    scale: 0.96,
    height: 0,
    paddingTop: 0,
    paddingBottom: 0,
    marginTop: 0,
    marginBottom: 0,
    duration: 0.3,
    ease: 'power2.inOut',
    onComplete: done,
    onInterrupt: done
  })
}

function enter(
  element: Element,
  done: () => void
) {
  if (reducedMotion()) {
    done()
    return
  }

  gsap.fromTo(
    element,
    {
      opacity: 0,
      y: 15,
      scale: 0.97
    },
    {
      opacity: 1,
      y: 0,
      scale: 1,
      duration: 0.4,
      ease: 'power3.out',
      clearProps: 'opacity,transform',
      onComplete: done,
      onInterrupt: done
    }
  )
}

/* ==========================================
   RETRY SYNCHRONISATION
========================================== */

async function retrySync() {
  if (cart.busy) return

  try {
    await cart.sync()
  } catch (error) {
    console.error(
      '[CART SYNC]',
      error
    )
  }
}

/* ==========================================
   LIFECYCLE
========================================== */

onMounted(async () => {
  await nextTick()

  if (!disposed) {
    animateEntrance()
  }
})

onBeforeUnmount(() => {
  disposed = true

  entranceContext?.revert()
  totalTween?.kill()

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
    class="cb-page"
  >

    <!-- =====================================
         PAGE HEADING
    ====================================== -->

    <header class="cb-heading">

      <div class="cb-heading-copy">

        <span class="cb-eyebrow">
          YOUR SHOPPING
        </span>

        <h1>My basket<span>.</span></h1>

        <p v-if="!isEmpty">
          {{ cart.count }} {{ itemLabel }}
          from
          {{ storeCount }} {{ storeLabel }}
        </p>

        <p v-else>
          Your favourites, all in one place.
        </p>

      </div>

      <div
        class="cb-heading-icon"
        aria-hidden="true"
      >

        <i class="fa-solid fa-basket-shopping" />

        <span
          v-if="cart.count"
          class="cb-heading-count"
        >
          {{ cart.count > 99 ? '99+' : cart.count }}
        </span>

      </div>

    </header>

    <!-- =====================================
         BASKET STATUS
    ====================================== -->

    <div
      v-if="!isEmpty && !cart.error"
      class="cb-status"
      :class="{
        'cb-status-warning': basketInvalid
      }"
    >

      <div class="cb-status-icon">

        <i
          :class="[
            'fa-solid',
            cart.busy
              ? 'fa-spinner fa-spin'
              : basketInvalid
                ? 'fa-circle-exclamation'
                : 'fa-shield-halved'
          ]"
        />

      </div>

      <div class="cb-status-copy">

        <strong>
          {{
            cart.busy
              ? 'Updating your basket'
              : basketInvalid
                ? 'Your basket needs attention'
                : 'Your basket is looking good'
          }}
        </strong>

        <p>
          {{
            cart.busy
              ? 'Please wait a moment.'
              : basketInvalid
                ? 'Review unavailable items before checkout.'
                : 'Review your items before checking out.'
          }}
        </p>

      </div>

      <i
        v-if="!basketInvalid && !cart.busy"
        class="fa-solid fa-check cb-status-check"
      />

    </div>

    <!-- =====================================
         ERROR STATE
    ====================================== -->

    <div
      v-if="cart.error"
      class="cb-error"
      role="alert"
    >

      <i class="fa-solid fa-circle-exclamation" />

      <div class="cb-error-copy">

        <strong>Unable to update basket</strong>

        <p>{{ cart.error }}</p>

      </div>

      <button
        type="button"
        :disabled="cart.busy"
        @click="retrySync"
      >
        <i class="fa-solid fa-rotate-right" />
        Retry
      </button>

    </div>

    <!-- =====================================
         EMPTY BASKET
    ====================================== -->

    <div
      v-if="isEmpty"
      class="cb-empty"
    >

      <div class="cb-empty-art">

        <span class="cb-empty-orbit" />

        <span class="cb-empty-orbit cb-empty-orbit-two" />

        <div class="cb-empty-basket">
          <i class="fa-solid fa-basket-shopping" />
        </div>

        <div class="cb-empty-plus">
          <i class="fa-solid fa-plus" />
        </div>

      </div>

      <span class="cb-eyebrow">
        SOMETHING GOOD AWAITS
      </span>

      <h2>Your basket is empty.</h2>

      <p>
        Discover your favourite products and
        amazing local stores on Chopinz.
      </p>

      <router-link
        to="/products"
        class="cb-primary cb-empty-button"
      >
        <i class="fa-solid fa-bag-shopping" />

        Start shopping

        <i class="fa-solid fa-arrow-right" />
      </router-link>

      <router-link
        to="/stores"
        class="cb-secondary-link"
      >
        Explore stores
      </router-link>

    </div>

    <!-- =====================================
         CART CONTENT
    ====================================== -->

    <template v-else>

      <div class="cb-cart-layout">

        <div class="cb-store-list">

          <!-- Store groups -->

          <TransitionGroup
            tag="div"
            class="cb-store-groups"
            :css="false"
            @enter="enter"
            @before-leave="beforeLeave"
            @leave="leave"
          >

            <section
              v-for="group in groups"
              :key="group.key"
              class="cb-store-card"
            >

              <!-- Store heading -->

              <div class="cb-store-header">

                <div class="cb-store-icon">
                  <i class="fa-solid fa-store" />
                </div>

                <div class="cb-store-copy">

                  <h2>{{ group.name }}</h2>

                  <p>
                    {{ group.count }}
                    {{
                      group.count === 1
                        ? 'item'
                        : 'items'
                    }}
                  </p>

                </div>

                <span class="cb-store-tag">
                  <i class="fa-solid fa-bag-shopping" />
                  Store
                </span>

              </div>

              <!-- Store products -->

              <TransitionGroup
                tag="div"
                class="cb-lines"
                :css="false"
                @enter="enter"
                @before-leave="beforeLeave"
                @leave="leave"
              >

                <article
                  v-for="line in group.lines"
                  :key="lineKey(line)"
                  :data-cart-line="lineKey(line)"
                  class="cb-line"
                  :class="{
                    'cb-line-invalid':
                      line.valid === false,
                    'cb-line-updating':
                      updatingLine === lineKey(line),
                    'cb-line-removing':
                      removingLine === lineKey(line)
                  }"
                >

                  <!-- Product image -->

                  <div class="cb-product-image">

                    <img
                      v-if="line.product?.image_path"
                      :src="media(line.product.image_path)"
                      :alt="line.product?.name || 'Product'"
                      loading="lazy"
                    />

                    <div
                      v-else
                      class="cb-image-placeholder"
                    >
                      <i class="fa-solid fa-box-open" />
                    </div>

                    <span
                      v-if="line.valid === false"
                      class="cb-image-warning"
                    >
                      <i class="fa-solid fa-exclamation" />
                    </span>

                  </div>

                  <!-- Product details -->

                  <div class="cb-line-details">

                    <div class="cb-line-heading">

                      <h3>
                        {{
                          line.product?.name ||
                          'Unavailable product'
                        }}
                      </h3>

                      <button
                        type="button"
                        class="cb-remove-button"
                        :disabled="
                          cart.busy ||
                          !!updatingLine ||
                          !!removingLine
                        "
                        :aria-label="
                          `Remove ${line.product?.name || 'item'}`
                        "
                        @click="removeLine(line)"
                        @pointerdown="animatePress"
                      >

                        <i
                          :class="[
                            'fa-solid',
                            removingLine === lineKey(line)
                              ? 'fa-spinner fa-spin'
                              : 'fa-trash-can'
                          ]"
                        />

                      </button>

                    </div>

                    <!-- Variant information -->

                    <p
                      v-if="lineOptions(line)"
                      class="cb-variant"
                    >
                      {{ lineOptions(line) }}
                    </p>

                    <p
                      v-if="lineModifiers(line)"
                      class="cb-modifiers"
                    >
                      {{ lineModifiers(line) }}
                    </p>

                    <!-- Price -->

                    <strong class="cb-line-price">
                      {{ money(line.line_total_kobo) }}
                    </strong>

                    <!-- Quantity controls -->

                    <div class="cb-line-actions">

                      <div
                        class="cb-quantity"
                        :class="{
                          'cb-quantity-busy':
                            updatingLine === lineKey(line)
                        }"
                      >

                        <button
                          type="button"
                          class="cb-quantity-button"
                          :disabled="
                            cart.busy ||
                            !!updatingLine ||
                            !!removingLine
                          "
                          :aria-label="
                            `Decrease quantity of ${line.product?.name || 'item'}`
                          "
                          @click="
                            change(
                              line,
                              line.quantity - 1
                            )
                          "
                          @pointerdown="animatePress"
                        >
                          <i class="fa-solid fa-minus" />
                        </button>

                        <span class="cb-quantity-value">

                          <i
                            v-if="
                              updatingLine === lineKey(line)
                            "
                            class="fa-solid fa-spinner fa-spin"
                          />

                          <template v-else>
                            {{ line.quantity }}
                          </template>

                        </span>

                        <button
                          type="button"
                          class="cb-quantity-button cb-quantity-add"
                          :disabled="
                            cart.busy ||
                            !!updatingLine ||
                            !!removingLine ||
                            line.valid === false
                          "
                          :aria-label="
                            `Increase quantity of ${line.product?.name || 'item'}`
                          "
                          @click="
                            change(
                              line,
                              line.quantity + 1
                            )
                          "
                          @pointerdown="animatePress"
                        >
                          <i class="fa-solid fa-plus" />
                        </button>

                      </div>

                      <span class="cb-unit-price">
                        {{
                          money(
                            Math.round(
                              line.line_total_kobo /
                              Math.max(1, line.quantity)
                            )
                          )
                        }}
                        / item
                      </span>

                    </div>

                    <!-- Invalid product warning -->

                    <div
                      v-if="line.valid === false"
                      class="cb-line-warning"
                    >

                      <i class="fa-solid fa-circle-info" />

                      <span>
                        {{
                          line.reason ||
                          'This item is currently unavailable.'
                        }}
                      </span>

                    </div>

                  </div>

                </article>

              </TransitionGroup>

              <!-- Store subtotal -->

              <div class="cb-store-subtotal">

                <span>Store subtotal</span>

                <strong>
                  {{ money(group.subtotal) }}
                </strong>

              </div>

            </section>

          </TransitionGroup>

          <!-- Continue shopping -->

          <router-link
            to="/products"
            class="cb-continue"
          >
            <i class="fa-solid fa-arrow-left" />

            Continue shopping

            <i class="fa-solid fa-bag-shopping cb-continue-icon" />
          </router-link>

        </div>

        <!-- ===================================
             ORDER SUMMARY
        ==================================== -->

        <aside
          ref="summaryRef"
          class="cb-summary"
        >

          <div class="cb-summary-header">

            <div>

              <span class="cb-eyebrow">
                ALMOST THERE
              </span>

              <h2>Order summary</h2>

            </div>

            <div class="cb-summary-icon">
              <i class="fa-solid fa-receipt" />
            </div>

          </div>

          <div class="cb-summary-lines">

            <div class="cb-summary-row">

              <span>
                Subtotal
                ({{ cart.count }} {{ itemLabel }})
              </span>

              <strong>
                {{ money(cart.subtotal) }}
              </strong>

            </div>

            <div class="cb-summary-row">

              <span>Stores</span>

              <strong>
                {{ storeCount }}
              </strong>

            </div>

            <div class="cb-summary-row">

              <span>Delivery</span>

              <span class="cb-summary-muted">
                At checkout
              </span>

            </div>

          </div>

          <div class="cb-delivery-note">

            <i class="fa-solid fa-truck-fast" />

            <p>
              Choose delivery or pickup for each
              store during checkout.
            </p>

          </div>

          <!-- Animated total -->

          <div class="cb-total">

            <div>

              <span>Basket subtotal</span>

              <small>Excluding delivery</small>

            </div>

            <strong
              ref="totalRef"
              class="cb-total-value"
            >
              {{ money(displayedSubtotal) }}
            </strong>

          </div>

          <!-- Checkout actions -->

          <router-link
            v-if="!cart.uid && !cart.busy"
            to="/login?redirect=/checkout"
            class="cb-primary cb-checkout"
          >

            <i class="fa-solid fa-right-to-bracket" />

            <span>Sign in to checkout</span>

            <i class="fa-solid fa-arrow-right" />

          </router-link>

          <router-link
            v-else-if="cart.uid && canCheckout"
            to="/checkout"
            class="cb-primary cb-checkout"
          >

            <i class="fa-solid fa-lock" />

            <span>Proceed to checkout</span>

            <i class="fa-solid fa-arrow-right" />

          </router-link>

          <button
            v-else
            type="button"
            class="cb-primary cb-checkout cb-checkout-disabled"
            disabled
          >

            <i
              :class="[
                'fa-solid',
                cart.busy
                  ? 'fa-spinner fa-spin'
                  : 'fa-lock'
              ]"
            />

            <span>
              {{
                cart.busy
                  ? 'Updating basket...'
                  : 'Review your basket'
              }}
            </span>

          </button>

          <!-- Checkout reassurance -->

          <div class="cb-secure">

            <i class="fa-solid fa-shield-halved" />

            Secure and seamless checkout

          </div>

        </aside>

      </div>

    </template>

  </section>
</template>

<style scoped>
/* ==========================================
   DESIGN SYSTEM
========================================== */

.cb-page {
  --cb-green: #00532d;
  --cb-dark: #00351e;
  --cb-emerald: #087b45;
  --cb-text: #192d22;
  --cb-muted: #77877d;
  --cb-border: #e4ebe5;
  --cb-surface: #fff;
  --cb-soft: #edf5ee;

  display: flex;
  flex-direction: column;
  gap: 20px;

  width: 100%;
  min-width: 0;

  padding-bottom: 26px;
}

.cb-page,
.cb-page * {
  box-sizing: border-box;
}

/* ==========================================
   PAGE HEADING
========================================== */

.cb-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 15px;

  padding: 7px 2px 3px;
}

.cb-heading-copy {
  flex: 1;
  min-width: 0;
}

.cb-eyebrow {
  display: block;

  color: var(--cb-green);

  font-size: 9px;
  font-weight: 700;
  letter-spacing: 1.7px;
  line-height: 1.4;
}

.cb-heading h1 {
  margin: 7px 0 6px;

  color: var(--cb-text);

  font-size: clamp(28px, 7vw, 36px);
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: -1.7px;
}

.cb-heading h1 span {
  color: var(--cb-emerald);
}

.cb-heading p {
  margin: 0;

  color: var(--cb-muted);

  font-size: 12px;
  line-height: 1.6;
}

.cb-heading-icon {
  position: relative;

  display: grid;
  place-items: center;

  flex-shrink: 0;

  width: 66px;
  height: 66px;

  border: 1px solid #dbe9df;
  border-radius: 22px;

  background: linear-gradient(
    145deg,
    #f0f7f1,
    #dcecdf
  );

  color: var(--cb-green);
  font-size: 26px;

  box-shadow:
    0 5px 15px rgba(0, 83, 45, 0.05);
}

.cb-heading-count {
  position: absolute;

  top: -5px;
  right: -5px;

  display: grid;
  place-items: center;

  min-width: 22px;
  height: 22px;

  padding: 0 5px;

  border: 2px solid #f6f8f6;
  border-radius: 20px;

  background: var(--cb-green);

  color: #fff;
  font-size: 10px;
  font-weight: 700;
}

/* ==========================================
   BASKET STATUS
========================================== */

.cb-status {
  display: flex;
  align-items: center;
  gap: 12px;

  padding: 13px;

  border: 1px solid #dceadf;
  border-radius: 16px;

  background: linear-gradient(
    120deg,
    #e8f3eb,
    #f3f8f2
  );
}

.cb-status-icon {
  display: grid;
  place-items: center;

  flex-shrink: 0;

  width: 36px;
  height: 36px;

  border-radius: 11px;

  background: rgba(0, 83, 45, 0.07);

  color: var(--cb-green);
  font-size: 17px;
}

.cb-status-copy {
  flex: 1;
  min-width: 0;
}

.cb-status-copy strong {
  display: block;

  color: var(--cb-green);

  font-size: 12px;
  font-weight: 700;
}

.cb-status-copy p {
  margin: 4px 0 0;

  color: #64806d;

  font-size: 10px;
  line-height: 1.5;
}

.cb-status-check {
  color: var(--cb-emerald);
  font-size: 13px;
}

.cb-status-warning {
  border-color: #f0e0c5;

  background: #fff8eb;
}

.cb-status-warning .cb-status-icon {
  background: #f8ecd4;

  color: #a9792b;
}

.cb-status-warning .cb-status-copy strong {
  color: #916320;
}

.cb-status-warning .cb-status-copy p {
  color: #9b825d;
}

/* ==========================================
   ERROR STATE
========================================== */

.cb-error {
  display: flex;
  align-items: center;
  gap: 10px;

  padding: 14px;

  border: 1px solid #f2d8d8;
  border-radius: 15px;

  background: #fff4f4;

  color: #b44e4e;
}

.cb-error-copy {
  flex: 1;
  min-width: 0;
}

.cb-error-copy strong {
  font-size: 12px;
}

.cb-error-copy p {
  margin: 4px 0 0;

  font-size: 11px;
  line-height: 1.5;

  overflow-wrap: anywhere;
}

.cb-error button {
  display: flex;
  align-items: center;
  gap: 5px;

  padding: 8px 10px;

  border: 1px solid #efcece;
  border-radius: 9px;

  background: #fff;

  color: #a44848;
  font-size: 11px;

  cursor: pointer;
}

/* ==========================================
   CART LAYOUT
========================================== */

.cb-cart-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 22px;
}

.cb-store-list,
.cb-store-groups {
  display: flex;
  flex-direction: column;
  gap: 16px;

  min-width: 0;
}

/* ==========================================
   STORE CARDS
========================================== */

.cb-store-card {
  overflow: hidden;

  border: 1px solid var(--cb-border);
  border-radius: 21px;

  background: var(--cb-surface);

  box-shadow:
    0 4px 16px rgba(0, 40, 20, 0.035);
}

.cb-store-header {
  display: flex;
  align-items: center;
  gap: 11px;

  padding: 15px;

  border-bottom: 1px solid #edf1ed;

  background: linear-gradient(
    110deg,
    #f9fcf9,
    #fff
  );
}

.cb-store-icon {
  display: grid;
  place-items: center;

  flex-shrink: 0;

  width: 42px;
  height: 42px;

  border: 1px solid #deebe0;
  border-radius: 13px;

  background: linear-gradient(
    145deg,
    #edf6ee,
    #e1eee4
  );

  color: var(--cb-green);
  font-size: 17px;
}

.cb-store-copy {
  flex: 1;
  min-width: 0;
}

.cb-store-copy h2 {
  margin: 0 0 4px;

  color: var(--cb-text);

  font-size: 15px;
  font-weight: 750;
  letter-spacing: -0.3px;

  overflow-wrap: anywhere;
}

.cb-store-copy p {
  margin: 0;

  color: var(--cb-muted);

  font-size: 11px;
}

.cb-store-tag {
  display: flex;
  align-items: center;
  gap: 5px;

  padding: 6px 9px;

  border-radius: 20px;

  background: #edf5ee;

  color: var(--cb-green);

  font-size: 9px;
  font-weight: 600;
}

/* ==========================================
   CART PRODUCT ROWS
========================================== */

.cb-lines {
  padding: 0 15px;
}

.cb-line {
  position: relative;

  display: flex;
  align-items: flex-start;
  gap: 12px;

  padding: 17px 0;

  border-bottom: 1px solid #edf1ed;

  transition:
    opacity 0.2s ease,
    background 0.2s ease;
}

.cb-line:last-child {
  border-bottom: 0;
}

.cb-line-updating {
  opacity: 0.7;
}

.cb-line-removing {
  opacity: 0.5;
}

/* ==========================================
   PRODUCT IMAGE
========================================== */

.cb-product-image {
  position: relative;

  flex-shrink: 0;

  width: 86px;
  height: 96px;

  overflow: hidden;

  border: 1px solid #e9eee8;
  border-radius: 15px;

  background: #f0f4ef;
}

.cb-product-image img {
  display: block;

  width: 100%;
  height: 100%;

  object-fit: cover;
}

.cb-image-placeholder {
  display: grid;
  place-items: center;

  width: 100%;
  height: 100%;

  color: #92af9b;
  font-size: 27px;
}

.cb-image-warning {
  position: absolute;

  right: 5px;
  bottom: 5px;

  display: grid;
  place-items: center;

  width: 20px;
  height: 20px;

  border: 2px solid #fff;
  border-radius: 50%;

  background: #b88237;

  color: #fff;
  font-size: 10px;
}

/* ==========================================
   PRODUCT DETAILS
========================================== */

.cb-line-details {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;

  flex: 1;
  min-width: 0;
}

.cb-line-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 7px;

  width: 100%;
}

.cb-line-heading h3 {
  flex: 1;

  margin: 0;

  color: var(--cb-text);

  font-size: 13px;
  font-weight: 700;
  line-height: 1.5;

  overflow-wrap: anywhere;
}

.cb-variant,
.cb-modifiers {
  margin: 0;

  color: var(--cb-muted);

  font-size: 10px;
  line-height: 1.5;

  overflow-wrap: anywhere;
}

.cb-line-price {
  display: block;

  margin-top: 3px;

  color: var(--cb-green);

  font-size: 16px;
  font-weight: 800;
  letter-spacing: -0.45px;

  font-variant-numeric: tabular-nums;
}

.cb-remove-button {
  display: grid;
  place-items: center;

  flex-shrink: 0;

  width: 29px;
  height: 29px;

  margin-top: -4px;

  border: 0;
  border-radius: 9px;

  background: #f6f8f6;

  color: #98a59b;
  font-size: 12px;

  cursor: pointer;

  transition:
    color 0.2s ease,
    background 0.2s ease;
}

.cb-remove-button:hover {
  background: #fff0f0;

  color: #b94e4e;
}

.cb-remove-button:disabled {
  opacity: 0.5;

  cursor: not-allowed;
}

/* ==========================================
   QUANTITY CONTROLS
========================================== */

.cb-line-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;

  width: 100%;

  margin-top: 5px;
}

.cb-quantity {
  display: inline-flex;
  align-items: center;

  flex-shrink: 0;

  padding: 3px;

  border: 1px solid #dce7de;
  border-radius: 12px;

  background: #f9fcf9;
}

.cb-quantity-button {
  display: grid;
  place-items: center;

  width: 30px;
  height: 32px;

  padding: 0;

  border: 0;
  border-radius: 8px;

  background: transparent;

  color: var(--cb-green);
  font-size: 11px;

  cursor: pointer;

  transition:
    background 0.2s ease,
    color 0.2s ease;
}

.cb-quantity-add {
  background: #e6f0e8;
}

.cb-quantity-button:hover {
  background: var(--cb-green);

  color: #fff;
}

.cb-quantity-button:disabled {
  opacity: 0.4;

  cursor: not-allowed;
}

.cb-quantity-value {
  display: grid;
  place-items: center;

  min-width: 27px;

  color: var(--cb-text);

  font-size: 12px;
  font-weight: 700;

  font-variant-numeric: tabular-nums;
}

.cb-quantity-value i {
  color: var(--cb-green);

  font-size: 11px;
}

.cb-unit-price {
  color: var(--cb-muted);

  font-size: 9px;

  white-space: nowrap;
}

/* ==========================================
   INVALID PRODUCT
========================================== */

.cb-line-invalid .cb-product-image {
  opacity: 0.65;
}

.cb-line-warning {
  display: flex;
  align-items: flex-start;
  gap: 6px;

  width: 100%;

  margin-top: 4px;
  padding: 8px;

  border-radius: 9px;

  background: #fff5e6;

  color: #a2793c;

  font-size: 10px;
  line-height: 1.5;
}

.cb-line-warning i {
  margin-top: 2px;
}

/* ==========================================
   STORE SUBTOTAL
========================================== */

.cb-store-subtotal {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;

  padding: 12px 15px;

  border-top: 1px solid #edf1ed;

  background: #fafcf9;
}

.cb-store-subtotal span {
  color: var(--cb-muted);

  font-size: 11px;
}

.cb-store-subtotal strong {
  color: var(--cb-green);

  font-size: 13px;
  font-weight: 750;

  font-variant-numeric: tabular-nums;
}

/* ==========================================
   CONTINUE SHOPPING
========================================== */

.cb-continue {
  display: flex;
  align-items: center;
  gap: 9px;

  min-height: 45px;

  padding: 10px 14px;

  border: 1px dashed #c8ddce;
  border-radius: 13px;

  background: #f7fbf7;

  color: var(--cb-green);

  font-size: 12px;
  font-weight: 600;

  text-decoration: none;
}

.cb-continue-icon {
  margin-left: auto;

  color: #91b39a;
}

/* ==========================================
   ORDER SUMMARY
========================================== */

.cb-summary {
  position: relative;
  isolation: isolate;

  display: flex;
  flex-direction: column;
  gap: 19px;

  align-self: start;

  padding: 20px;

  overflow: hidden;

  border: 1px solid var(--cb-border);
  border-radius: 23px;

  background: #fff;

  box-shadow:
    0 7px 24px rgba(0, 50, 25, 0.05);
}

.cb-summary::before {
  position: absolute;

  top: 0;
  left: 0;
  right: 0;

  height: 3px;

  background: linear-gradient(
    90deg,
    #00351e,
    #00532d,
    #087b45
  );

  content: '';
}

.cb-summary-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.cb-summary-header h2 {
  margin: 6px 0 0;

  color: var(--cb-text);

  font-size: 21px;
  font-weight: 800;
  letter-spacing: -0.8px;
}

.cb-summary-icon {
  display: grid;
  place-items: center;

  width: 43px;
  height: 43px;

  border-radius: 13px;

  background: #edf5ee;

  color: var(--cb-green);
  font-size: 18px;
}

.cb-summary-lines {
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.cb-summary-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;

  color: var(--cb-muted);

  font-size: 12px;
}

.cb-summary-row strong {
  color: var(--cb-text);

  font-size: 12px;
  font-weight: 700;
}

.cb-summary-muted {
  font-size: 11px;
}

/* ==========================================
   DELIVERY NOTE
========================================== */

.cb-delivery-note {
  display: flex;
  align-items: center;
  gap: 10px;

  padding: 12px;

  border: 1px solid #e6eee6;
  border-radius: 13px;

  background: #f5f9f5;
}

.cb-delivery-note i {
  flex-shrink: 0;

  color: var(--cb-green);
  font-size: 17px;
}

.cb-delivery-note p {
  margin: 0;

  color: #718678;

  font-size: 11px;
  line-height: 1.6;
}

/* ==========================================
   ANIMATED TOTAL
========================================== */

.cb-total {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;

  padding-top: 18px;

  border-top: 1px dashed #dce7de;
}

.cb-total > div {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.cb-total span {
  color: var(--cb-text);

  font-size: 13px;
  font-weight: 700;
}

.cb-total small {
  color: var(--cb-muted);

  font-size: 10px;
}

.cb-total-value {
  color: var(--cb-green);

  font-size: clamp(21px, 5.5vw, 27px);
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: -1px;

  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

/* ==========================================
   PRIMARY BUTTONS
========================================== */

.cb-primary {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 11px;

  min-height: 53px;

  padding: 14px 17px;

  border: 1px solid transparent;
  border-radius: 15px;

  background: linear-gradient(
    120deg,
    #003d23,
    #00532d 55%,
    #08713f
  );

  color: #fff;

  font-size: 13px;
  font-weight: 700;

  text-decoration: none;

  cursor: pointer;

  box-shadow:
    0 7px 17px rgba(0, 83, 45, 0.15);

  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease;
}

.cb-primary:hover {
  color: #fff;

  box-shadow:
    0 9px 23px rgba(0, 83, 45, 0.2);
}

.cb-primary:active {
  transform: scale(0.98);
}

.cb-checkout {
  width: 100%;
}

.cb-checkout span {
  flex: 1;

  text-align: center;
}

.cb-checkout i {
  font-size: 13px;
}

.cb-checkout-disabled {
  background: #e8eee9;

  color: #91a296;

  box-shadow: none;

  cursor: not-allowed;
}

.cb-checkout-disabled:hover {
  color: #91a296;

  box-shadow: none;
}

/* ==========================================
   SECURE CHECKOUT NOTE
========================================== */

.cb-secure {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;

  margin-top: -7px;

  color: #809589;

  font-size: 10px;
}

.cb-secure i {
  color: #709780;

  font-size: 11px;
}

/* ==========================================
   EMPTY BASKET
========================================== */

.cb-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 13px;

  padding: 35px 22px;

  border: 1px solid var(--cb-border);
  border-radius: 24px;

  background: linear-gradient(
    180deg,
    #fff,
    #f9fcf9
  );

  text-align: center;
}

.cb-empty-art {
  position: relative;

  display: grid;
  place-items: center;

  width: 170px;
  height: 170px;

  margin-bottom: 8px;
}

.cb-empty-orbit {
  position: absolute;

  width: 160px;
  height: 160px;

  border: 1px dashed #d8e8dc;
  border-radius: 50%;
}

.cb-empty-orbit-two {
  width: 135px;
  height: 135px;

  border-style: solid;

  background: #edf5ee;
}

.cb-empty-basket {
  position: relative;

  display: grid;
  place-items: center;

  width: 100px;
  height: 100px;

  border: 1px solid #d8e9db;
  border-radius: 30px;

  background: linear-gradient(
    145deg,
    #e6f2e8,
    #d2e7d7
  );

  color: var(--cb-green);

  font-size: 43px;

  transform: rotate(-8deg);

  box-shadow:
    0 9px 20px rgba(0, 83, 45, 0.08);
}

.cb-empty-plus {
  position: absolute;

  right: 22px;
  bottom: 25px;

  display: grid;
  place-items: center;

  width: 33px;
  height: 33px;

  border: 3px solid #fff;
  border-radius: 12px;

  background: var(--cb-green);

  color: #fff;
  font-size: 13px;
}

.cb-empty h2 {
  margin: 0;

  color: var(--cb-text);

  font-size: 25px;
  font-weight: 800;
  letter-spacing: -0.9px;
}

.cb-empty p {
  max-width: 270px;

  margin: 0;

  color: var(--cb-muted);

  font-size: 13px;
  line-height: 1.8;
}

.cb-empty-button {
  width: 100%;
  max-width: 280px;

  margin-top: 12px;
}

.cb-empty-button i:last-child {
  margin-left: auto;
}

.cb-secondary-link {
  padding: 8px;

  color: var(--cb-green);

  font-size: 12px;
  font-weight: 600;

  text-decoration: none;
}

/* ==========================================
   ACCESSIBILITY
========================================== */

.cb-page button:focus-visible,
.cb-page a:focus-visible {
  outline: 2px solid #438a60;
  outline-offset: 3px;
}

/* ==========================================
   SMALL DEVICES
========================================== */

@media (max-width: 360px) {
  .cb-page {
    gap: 16px;
  }

  .cb-heading-icon {
    width: 58px;
    height: 58px;

    font-size: 23px;
  }

  .cb-product-image {
    width: 70px;
    height: 84px;
  }

  .cb-lines {
    padding: 0 12px;
  }

  .cb-line {
    gap: 9px;
  }

  .cb-store-header {
    padding: 12px;
  }

  .cb-store-tag {
    display: none;
  }

  .cb-summary {
    padding: 16px;
  }

  .cb-line-price {
    font-size: 14px;
  }

  .cb-quantity-button {
    width: 28px;
  }

  .cb-unit-price {
    font-size: 9px;
  }
}

/* ==========================================
   REDUCED MOTION
========================================== */

@media (prefers-reduced-motion: reduce) {
  .cb-page *,
  .cb-page *::before,
  .cb-page *::after {
    animation: none !important;
    transition: none !important;
  }
}
</style>
