
<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useMarketplaceCart } from '@/stores/cart'
import { get, money, errorText } from '@/services/marketplace'
import { checkout } from '@/services/checkout'
import { fulfilment } from '@/services/fulfilment'
import { wallet } from '@/services/wallet'

import '@/components/checkout/checkout.css'

// ==========================================
// STATE
// ==========================================

const cart = useMarketplaceCart()
const router = useRouter()

const busy = ref(false)
const error = ref('')
const ready = ref(false)
const step = ref(1)

const addresses = ref<any[]>([])
const locations = ref<Record<string, any>>({})
const choices = ref<Record<string, any>>({})
const quotes = ref<Record<string, any[]>>({})

const preview = ref<any>(null)
const providers = ref<any[]>([])
const provider = ref('')

// ==========================================
// WALLET STATE
// ==========================================

const walletBalance = ref<number | null>(null)
const walletLoading = ref(false)
const walletError = ref('')

// ==========================================
// COMPUTED
// ==========================================

const groups = computed(() => {
  const map: Record<string, any[]> = {}

  for (const line of cart.items) {
    (map[line.location_id] ??= []).push(line)
  }

  return map
})

const fulfillment = computed(() =>
  Object.fromEntries(
    Object.entries(choices.value).map(([id, choice]) => [
      id,
      choice.method === 'pickup'
        ? { method: 'pickup' }
        : {
            method: 'delivery',
            quote_id: choice.quote_id
          }
    ])
  )
)

const valid = computed(() =>
  Object.keys(groups.value).length > 0 &&
  Object.keys(groups.value).every(id => {
    const choice = choices.value[id]

    if (!choice) return false

    if (choice.method === 'pickup') {
      return !!locations.value[id]?.pickup_enabled
    }

    return (
      choice.method === 'delivery' &&
      locations.value[id]?.delivery_enabled &&
      !!choice.quote_id &&
      quotes.value[id]?.some(
        quote =>
          quote.id === choice.quote_id &&
          Date.parse(quote.expires_at) > Date.now()
      )
    )
  })
)

const walletAvailable = computed(() =>
  providers.value.some(p => p.code === 'wallet')
)

const isWalletSelected = computed(
  () => provider.value === 'wallet'
)

const orderTotal = computed(() =>
  Number(preview.value?.total_kobo ?? cart.subtotal)
)

const hasSufficientBalance = computed(() => {
  if (!isWalletSelected.value) return true

  return (
    walletBalance.value !== null &&
    Number.isFinite(orderTotal.value) &&
    walletBalance.value >= orderTotal.value
  )
})

const remainingWalletBalance = computed(() =>
  Math.max(
    0,
    (walletBalance.value ?? 0) - orderTotal.value
  )
)

const walletShortfall = computed(() =>
  Math.max(
    0,
    orderTotal.value - (walletBalance.value ?? 0)
  )
)

const canCreateOrder = computed(() => {
  return (
    !busy.value &&
    !!preview.value &&
    !!provider.value &&
    providers.value.some(p => p.code === provider.value) &&
    valid.value &&
    cart.server?.valid !== false &&
    (
      !isWalletSelected.value ||
      (!walletLoading.value && hasSufficientBalance.value)
    )
  )
})

// ==========================================
// REQUEST HANDLER
// ==========================================

async function run(fn: () => Promise<void>) {
  if (busy.value) return

  busy.value = true
  error.value = ''

  try {
    await fn()
  } catch (e) {
    error.value = errorText(e)
    console.error('[CHECKOUT ERROR]', e)
  } finally {
    busy.value = false
  }
}

// ==========================================
// LOAD WALLET BALANCE
// ==========================================

async function loadWalletBalance() {
  if (walletLoading.value) return

  walletLoading.value = true
  walletError.value = ''

  try {
    const response = await wallet.balance()

    console.log('[CHECKOUT WALLET]', response)

    const amount =
      response?.wallet?.balance_kobo ??
      response?.balance_kobo ??
      response?.data?.wallet?.balance_kobo ??
      response?.data?.balance_kobo

    if (
      amount === null ||
      amount === undefined ||
      amount === '' ||
      !Number.isSafeInteger(Number(amount)) ||
      Number(amount) < 0
    ) {
      throw new Error('Invalid wallet balance response.')
    }

    walletBalance.value = Number(amount)
  } catch (e) {
    walletBalance.value = null
    walletError.value = 'Unable to retrieve your wallet balance.'

    console.error('[WALLET BALANCE ERROR]', e)
  } finally {
    walletLoading.value = false
  }
}

// ==========================================
// LOAD CHECKOUT
// ==========================================

async function load() {
  await run(async () => {
    ready.value = false

    await cart.sync()
    await cart.validate()

    if (!cart.uid) {
      await router.replace({
        name: 'login',
        query: {
          redirect: '/checkout'
        }
      })

      return
    }

    const [addressResponse, providerResponse] =
      await Promise.all([
        get('customer-addresses', {
          limit: 100
        }),
        checkout.providers()
      ])

    addresses.value = addressResponse.items || []

    providers.value =
      providerResponse.items ||
      providerResponse.data?.items ||
      []

    console.log(
      '[CHECKOUT PROVIDERS]',
      providers.value
    )

    // Preserve the backend's provider priority.
    provider.value = providers.value[0]?.code || ''

    locations.value = {}
    choices.value = {}
    quotes.value = {}

    const slugs = [
      ...new Set(
        cart.items
          .map(line => line.product?.store_slug)
          .filter(Boolean)
      )
    ]

    await Promise.all(
      slugs.map(async slug => {
        const store = await get('marketplace-store', {
          slug
        })

        for (const location of store.locations || []) {
          locations.value[location.id] = location
        }
      })
    )

    for (const id of Object.keys(groups.value)) {
      choices.value[id] = {
        method: locations.value[id]?.pickup_enabled
          ? 'pickup'
          : 'delivery',
        address_id: '',
        quote_id: ''
      }
    }

    ready.value = true

    if (walletAvailable.value) {
      await loadWalletBalance()
    }
  })
}

onMounted(load)

// ==========================================
// WATCHERS
// ==========================================

watch(
  choices,
  () => {
    preview.value = null
    step.value = 1
  },
  { deep: true }
)

watch(provider, async value => {
  if (
    value === 'wallet' &&
    walletBalance.value === null &&
    !walletLoading.value
  ) {
    await loadWalletBalance()
  }
})

// ==========================================
// DELIVERY QUOTES
// ==========================================

async function loadQuotes(id: string) {
  const choice = choices.value[id]

  if (!choice) return

  choice.quote_id = ''
  quotes.value[id] = []

  if (!choice.address_id) return

  await run(async () => {
    const addressId = choice.address_id

    const response = await fulfilment.quotes(
      id,
      addressId
    )

    if (choice.address_id === addressId) {
      quotes.value[id] = response.items || []
    }
  })
}

// ==========================================
// REVIEW ORDER
// ==========================================

async function review() {
  if (!valid.value || busy.value) return

  await run(async () => {
    preview.value = await checkout.preview(
      fulfillment.value
    )

    step.value = 2

    if (walletAvailable.value) {
      await loadWalletBalance()
    }
  })
}

// ==========================================
// CREATE ORDER
// ==========================================

async function create() {
  if (!canCreateOrder.value) {
    error.value =
      'Please select a valid payment method and check your wallet balance.'

    return
  }

  await run(async () => {
    if (!preview.value || !provider.value) return

    // Refresh wallet balance before creating the order.
    if (isWalletSelected.value) {
      await loadWalletBalance()

      if (walletBalance.value === null) {
        throw new Error(
          'Unable to verify your wallet balance. Please try again.'
        )
      }

      if (!hasSufficientBalance.value) {
        throw new Error(
          'Insufficient wallet balance. Please fund your wallet or choose another payment method.'
        )
      }
    }

    if (!valid.value) {
      throw new Error(
        'Your delivery quote may have expired. Please review your fulfilment options.'
      )
    }

    const selectedProvider = provider.value

    const body = {
      expected_total_kobo: preview.value.total_kobo,
      fulfillment: fulfillment.value
    }

    const fingerprint = JSON.stringify(body)
    const key = 'cz-checkout-' + cart.uid

    let saved: any

    try {
      saved = JSON.parse(
        sessionStorage.getItem(key) || 'null'
      )
    } catch {
      saved = null
    }

    if (saved && saved.fingerprint !== fingerprint) {
      throw new Error(
        'An earlier checkout may have been created. Check My orders before starting another checkout.'
      )
    }

    saved ||= {
      fingerprint,
      idempotency_key: crypto.randomUUID()
    }

    sessionStorage.setItem(
      key,
      JSON.stringify(saved)
    )

    const response = await checkout.create({
      ...body,
      idempotency_key: saved.idempotency_key
    })

    if (!response?.order_id) {
      throw new Error(
        'Unable to confirm order creation. Please check My orders before retrying.'
      )
    }

    sessionStorage.removeItem(key)

    // The payment page receives provider=wallet
    // when Chopinz Wallet is selected.
    await router.replace({
      name: 'customer-order',
      params: {
        orderId: response.order_id
      },
      query: {
        provider: selectedProvider
      }
    })

    cart.sync().catch(() => {})
  })
}
</script>

<template>
  <div class="cz4">

    <!-- HEADER -->
    <div class="cz4-heading">
      <router-link to="/cart">
        <i class="fa-solid fa-arrow-left" />
        Back to basket
      </router-link>

      <span>
        <i class="fa-solid fa-lock" />
        Secure checkout
      </span>
    </div>

    <h1>Make it yours.</h1>

    <p class="cz4-muted">
      One checkout. All your favourite local stores.
    </p>

    <!-- CHECKOUT STEPS -->
    <div class="cz4-steps">
      <span :class="{ active: step === 1 }">
        01 · Fulfilment
      </span>

      <span :class="{ active: step === 2 }">
        02 · Review
      </span>

      <span>
        03 · Payment
      </span>
    </div>

    <!-- ERROR -->
    <p
      v-if="error"
      class="cz4-error"
      role="alert"
    >
      <i class="fa-solid fa-circle-exclamation" />

      {{ error }}

      <router-link to="/account/orders">
        My orders
      </router-link>
    </p>

    <!-- LOADING -->
    <div v-if="!ready" class="cz4-panel">
      <p>
        {{
          busy
            ? 'Preparing your checkout…'
            : 'Unable to load checkout.'
        }}
      </p>

      <button v-if="!busy" @click="load">
        Retry
      </button>
    </div>

    <!-- CHECKOUT CONTENT -->
    <div v-else class="cz4-grid">
      <main>

        <!-- EMPTY CART -->
        <div
          v-if="!cart.items.length"
          class="cz4-panel"
        >
          Your basket is empty.

          <router-link to="/account/orders">
            View orders
          </router-link>
        </div>

        <!-- STORE GROUPS -->
        <section
          v-for="(lines, id) in groups"
          :key="id"
          class="cz4-panel cz4-enter"
        >
          <h2>
            <i class="fa-solid fa-store" />

            {{ lines[0].product?.store_name }}
          </h2>

          <p class="cz4-muted">
            {{ locations[id]?.name }}
            ·
            {{ locations[id]?.address }}
          </p>

          <!-- ORDER ITEMS -->
          <div
            v-for="(line, index) in lines"
            :key="`${line.variant_id}-${index}`"
            class="cz4-between"
          >
            <span>
              {{ line.quantity }} ×
              {{ line.product?.name }}

              <small>
                {{
                  (line.modifiers || [])
                    .map((m: any) => m.name)
                    .join(', ')
                }}
              </small>
            </span>

            <strong>
              {{ money(line.line_total_kobo) }}
            </strong>
          </div>

          <!-- FULFILMENT OPTIONS -->
          <div
            v-if="choices[id]"
            class="cz4-options"
          >
            <label
              v-if="locations[id]?.pickup_enabled"
              :class="{
                selected: choices[id].method === 'pickup'
              }"
            >
              <input
                v-model="choices[id].method"
                type="radio"
                value="pickup"
                :disabled="busy"
              />

              <i class="fa-solid fa-bag-shopping" />

              Pickup

              <small>Collect at store</small>
            </label>

            <label
              v-if="locations[id]?.delivery_enabled"
              :class="{
                selected: choices[id].method === 'delivery'
              }"
            >
              <input
                v-model="choices[id].method"
                type="radio"
                value="delivery"
                :disabled="busy"
              />

              <i class="fa-solid fa-truck" />

              Delivery

              <small>Choose a quote</small>
            </label>
          </div>

          <!-- DELIVERY ADDRESS AND QUOTES -->
          <div
            v-if="choices[id]?.method === 'delivery'"
            class="cz4-fields"
          >
            <label>
              Delivery address

              <v-select v-model="choices[id].address_id" :items="addresses.map(a => ({title: `${a.label} — ${a.address}, ${a.city}`, value: a.id}))" :disabled="busy" placeholder="Select address" variant="outlined" density="comfortable" hide-details @update:model-value="loadQuotes(String(id))" />
            </label>

            <router-link to="/account/addresses">
              Manage addresses
            </router-link>

            <label>
              Delivery quote

              <v-select v-model="choices[id].quote_id" :items="(quotes[id] || []).map(q => ({title: `${q.provider} · ${money(q.amount_kobo)} · expires ${new Date(q.expires_at).toLocaleTimeString()}`, value: q.id}))" :disabled="busy" placeholder="Select quote" variant="outlined" density="comfortable" hide-details />
            </label>

            <p
              v-if="
                choices[id].address_id &&
                !quotes[id]?.length
              "
              class="cz4-muted"
            >
              No live delivery quote available.
              Choose pickup if offered.
            </p>

            <button
              :disabled="busy || !choices[id].address_id"
              @click="loadQuotes(String(id))"
            >
              <i class="fa-solid fa-rotate" />
              Refresh quotes
            </button>
          </div>
        </section>

        <!-- PAYMENT METHODS -->
        <section
          v-if="step === 2"
          class="cz4-panel cz4-enter"
        >
          <div class="cz-payment-heading">
            <h2>Payment method</h2>

            <span class="cz-payment-secure">
              <i class="fa-solid fa-shield-halved" />
              Secure
            </span>
          </div>

          <p class="cz4-muted">
            Choose how you would like to pay for your order.
          </p>

          <div class="cz-payment-methods">

            <div
              v-for="p in providers"
              :key="p.code"
              class="cz-payment-option"
              :class="{
                'is-selected': provider === p.code,
                'is-wallet': p.code === 'wallet'
              }"
            >
              <!-- SELECT PROVIDER -->
              <label class="cz-payment-select">
                <input
                  v-model="provider"
                  type="radio"
                  name="payment-provider"
                  :value="p.code"
                  :disabled="busy"
                />

                <div
                  class="cz-payment-icon"
                  :class="`provider-${p.code}`"
                >
                  <i
                    :class="[
                      'fa-solid',
                      p.code === 'wallet'
                        ? 'fa-wallet'
                        : 'fa-credit-card'
                    ]"
                  />
                </div>

                <div class="cz-payment-info">
                  <strong>{{ p.name }}</strong>

                  <small>
                    {{
                      p.code === 'wallet'
                        ? 'Pay directly from your Chopinz balance'
                        : 'Secure hosted payment'
                    }}
                  </small>
                </div>

                <span
                  class="cz-payment-radio"
                  :class="{
                    checked: provider === p.code
                  }"
                >
                  <i
                    v-if="provider === p.code"
                    class="fa-solid fa-check"
                  />
                </span>
              </label>

              <!-- WALLET DETAILS -->
              <div
                v-if="p.code === 'wallet'"
                class="cz-wallet-details"
              >
                <div class="cz-wallet-balance-card">
                  <div>
                    <span class="cz-wallet-caption">
                      AVAILABLE BALANCE
                    </span>

                    <strong class="cz-wallet-amount">
                      <i
                        v-if="walletLoading"
                        class="fa-solid fa-spinner fa-spin"
                      />

                      <template v-else>
                        {{
                          walletBalance !== null
                            ? money(walletBalance)
                            : 'Unavailable'
                        }}
                      </template>
                    </strong>
                  </div>

                  <button
                    type="button"
                    class="cz-wallet-refresh"
                    aria-label="Refresh wallet balance"
                    title="Refresh wallet balance"
                    :disabled="walletLoading || busy"
                    @click="loadWalletBalance"
                  >
                    <i
                      class="fa-solid fa-arrows-rotate"
                      :class="{
                        'fa-spin': walletLoading
                      }"
                    />
                  </button>
                </div>

                <!-- BALANCE ERROR -->
                <div
                  v-if="walletError && !walletLoading"
                  class="cz-wallet-warning"
                >
                  <i class="fa-solid fa-circle-info" />

                  <div>
                    <strong>Balance unavailable</strong>
                    <p>{{ walletError }}</p>

                    <button
                      type="button"
                      :disabled="busy"
                      @click="loadWalletBalance"
                    >
                      Try again
                    </button>
                  </div>
                </div>

                <!-- SUFFICIENT BALANCE -->
                <div
                  v-else-if="
                    isWalletSelected &&
                    !walletLoading &&
                    hasSufficientBalance
                  "
                  class="cz-wallet-success"
                >
                  <div class="cz-wallet-success-heading">
                    <i class="fa-solid fa-circle-check" />

                    Sufficient balance
                  </div>

                  <div class="cz-wallet-breakdown">
                    <span>Order payment</span>

                    <strong>
                      −{{ money(orderTotal) }}
                    </strong>
                  </div>

                  <div class="cz-wallet-breakdown">
                    <span>Balance after payment</span>

                    <strong>
                      {{ money(remainingWalletBalance) }}
                    </strong>
                  </div>
                </div>

                <!-- INSUFFICIENT BALANCE -->
                <div
                  v-else-if="
                    isWalletSelected &&
                    !walletLoading &&
                    walletBalance !== null &&
                    !hasSufficientBalance
                  "
                  class="cz-wallet-warning"
                >
                  <i
                    class="fa-solid fa-triangle-exclamation"
                  />

                  <div>
                    <strong>
                      Insufficient wallet balance
                    </strong>

                    <p>
                      You need an additional
                      {{ money(walletShortfall) }}
                      to complete this order.
                    </p>

                    <router-link to="/account/wallet">
                      Fund your wallet
                      <i class="fa-solid fa-arrow-right" />
                    </router-link>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <p
            v-if="!providers.length"
            class="cz4-error"
          >
            No payment method is currently available.
          </p>
        </section>
      </main>

      <!-- ORDER SUMMARY -->
      <aside class="cz4-panel cz4-summary">
        <h2>Order summary</h2>

        <div class="cz4-between">
          <span>Subtotal</span>

          <strong>
            {{
              money(
                preview?.subtotal_kobo ??
                cart.subtotal
              )
            }}
          </strong>
        </div>

        <div class="cz4-between">
          <span>Delivery</span>

          <strong>
            {{
              preview
                ? money(preview.delivery_kobo)
                : 'Calculated at review'
            }}
          </strong>
        </div>

        <div class="cz4-total">
          <span>Total</span>

          <strong>
            {{ money(orderTotal) }}
          </strong>
        </div>

        <!-- SELECTED WALLET SUMMARY -->
        <div
          v-if="
            step === 2 &&
            isWalletSelected &&
            walletBalance !== null
          "
          class="cz-wallet-summary"
        >
          <div class="cz-wallet-summary-heading">
            <i class="fa-solid fa-wallet" />

            Chopinz Wallet
          </div>

          <div class="cz-wallet-breakdown">
            <span>Available balance</span>

            <strong>
              {{ money(walletBalance) }}
            </strong>
          </div>

          <div
            v-if="hasSufficientBalance"
            class="cz-wallet-breakdown"
          >
            <span>Remaining balance</span>

            <strong>
              {{ money(remainingWalletBalance) }}
            </strong>
          </div>

          <div
            v-else
            class="cz-wallet-breakdown cz-wallet-danger"
          >
            <span>Amount needed</span>

            <strong>
              {{ money(walletShortfall) }}
            </strong>
          </div>
        </div>

        <!-- REVIEW BUTTON -->
        <button
          v-if="step === 1"
          class="cz4-btn"
          :disabled="
            busy ||
            !valid ||
            cart.server?.valid === false
          "
          @click="review"
        >
          <i
            v-if="busy"
            class="fa-solid fa-spinner fa-spin"
          />

          {{
            busy
              ? 'Checking…'
              : 'Review order'
          }}

          <i
            v-if="!busy"
            class="fa-solid fa-arrow-right"
          />
        </button>

        <!-- CONTINUE BUTTON -->
        <button
          v-else
          class="cz4-btn"
          :disabled="!canCreateOrder"
          @click="create"
        >
          <i
            v-if="busy"
            class="fa-solid fa-spinner fa-spin"
          />

          <i
            v-else-if="isWalletSelected"
            class="fa-solid fa-wallet"
          />

          {{
            busy
              ? 'Creating order…'
              : isWalletSelected
                ? 'Continue with wallet'
                : 'Create order & continue'
          }}

          <i
            v-if="!busy"
            class="fa-solid fa-arrow-right"
          />
        </button>

        <p class="cz4-muted cz-checkout-security">
          <i class="fa-solid fa-lock" />

          {{
            step === 2 && isWalletSelected
              ? 'Your wallet balance will be securely verified before payment is completed.'
              : 'Stock and prices are verified on the server. Payment is completed using your selected payment method.'
          }}
        </p>
      </aside>
    </div>
  </div>
</template>

<style scoped>
/* ==========================================
   PAYMENT HEADER
========================================== */

.cz-payment-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.cz-payment-heading h2 {
  margin: 0;
}

.cz-payment-secure {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  background: #edf7ef;
  color: #00532d;
  border-radius: 30px;
  font-size: 11px;
  font-weight: 600;
}

/* ==========================================
   PAYMENT METHODS
========================================== */

.cz-payment-methods {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 18px;
}

.cz-payment-option {
  border: 1.5px solid #e1e8e3;
  border-radius: 14px;
  background: #fff;
  overflow: hidden;
  transition:
    border-color 0.25s ease,
    background 0.25s ease,
    box-shadow 0.25s ease;
}

.cz-payment-option:hover {
  border-color: #8fbea0;
}

.cz-payment-option.is-selected {
  border-color: #00532d;
  background: #f5fbf6;
  box-shadow: 0 0 0 2px rgba(0, 83, 45, 0.05);
}

.cz-payment-select {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px;
  cursor: pointer;
  position: relative;
}

.cz-payment-select input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}

.cz-payment-select:focus-within {
  outline: 2px solid #00532d;
  outline-offset: -3px;
  border-radius: 12px;
}

.cz-payment-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 46px;
  height: 46px;
  min-width: 46px;
  border-radius: 12px;
  background: #f1f5f3;
  color: #00532d;
  font-size: 19px;
}

.cz-payment-icon.provider-wallet {
  background: #e2f3e7;
  color: #00532d;
}

.cz-payment-icon.provider-paystack {
  background: #eaf7fc;
  color: #00a6ce;
}

.cz-payment-icon.provider-flutterwave {
  background: #fff6e7;
  color: #d68b13;
}

.cz-payment-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.cz-payment-info strong {
  color: #17271e;
  font-size: 14px;
  font-weight: 700;
}

.cz-payment-info small {
  color: #77847c;
  font-size: 12px;
  line-height: 1.5;
}

.cz-payment-radio {
  width: 21px;
  height: 21px;
  min-width: 21px;
  border: 1.5px solid #b8c7bd;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
}

.cz-payment-radio.checked {
  background: #00532d;
  border-color: #00532d;
  color: #fff;
  font-size: 10px;
}

/* ==========================================
   WALLET BALANCE
========================================== */

.cz-wallet-details {
  padding: 0 16px 16px;
}

.cz-wallet-balance-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 18px;
  background: linear-gradient(
    135deg,
    #00532d,
    #087640
  );
  border-radius: 12px;
  color: #fff;
}

.cz-wallet-caption {
  display: block;
  margin-bottom: 8px;
  color: rgba(255, 255, 255, 0.72);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 1.3px;
}

.cz-wallet-amount {
  display: block;
  font-size: clamp(20px, 4vw, 27px);
  font-weight: 750;
  letter-spacing: -0.8px;
  color: #fff;
  font-variant-numeric: tabular-nums;
}

.cz-wallet-refresh {
  width: 35px;
  height: 35px;
  min-width: 35px;
  border: 1px solid rgba(255, 255, 255, 0.25);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.12);
  color: #fff;
  cursor: pointer;
  transition: background 0.2s ease;
}

.cz-wallet-refresh:hover {
  background: rgba(255, 255, 255, 0.22);
}

.cz-wallet-refresh:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

/* ==========================================
   SUFFICIENT BALANCE
========================================== */

.cz-wallet-success {
  padding: 14px;
  margin-top: 12px;
  border: 1px solid #d6eadb;
  background: #edf8ef;
  border-radius: 10px;
  color: #00532d;
}

.cz-wallet-success-heading {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  font-weight: 700;
  margin-bottom: 12px;
}

.cz-wallet-success-heading i {
  color: #00a54c;
}

.cz-wallet-breakdown {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
  line-height: 1.6;
  margin-top: 6px;
}

.cz-wallet-breakdown strong {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

/* ==========================================
   INSUFFICIENT BALANCE
========================================== */

.cz-wallet-warning {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-top: 12px;
  padding: 14px;
  background: #fff7e9;
  border: 1px solid #f4e2be;
  border-radius: 10px;
  color: #95601a;
  font-size: 12px;
}

.cz-wallet-warning > i {
  margin-top: 3px;
}

.cz-wallet-warning strong {
  font-size: 12px;
  font-weight: 700;
}

.cz-wallet-warning p {
  margin: 5px 0 8px;
  line-height: 1.6;
}

.cz-wallet-warning a,
.cz-wallet-warning button {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border: 0;
  padding: 0;
  background: transparent;
  color: #00532d;
  font-size: 12px;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
}

/* ==========================================
   ORDER SUMMARY
========================================== */

.cz-wallet-summary {
  margin: 16px 0;
  padding: 14px;
  background: #f0f7f1;
  border: 1px solid #dceadf;
  border-radius: 12px;
  color: #00532d;
}

.cz-wallet-summary-heading {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  font-size: 13px;
  font-weight: 700;
}

.cz-wallet-danger {
  color: #b45309;
}

.cz4-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.cz4-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.cz-checkout-security {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 11px;
  line-height: 1.7;
  margin-top: 14px;
}

.cz-checkout-security i {
  margin-top: 3px;
  color: #00532d;
}

/* ==========================================
   MOBILE RESPONSIVENESS
========================================== */

@media (max-width: 600px) {
  .cz-payment-select {
    padding: 12px;
    gap: 10px;
  }

  .cz-payment-icon {
    width: 40px;
    height: 40px;
    min-width: 40px;
    font-size: 16px;
  }

  .cz-payment-info strong {
    font-size: 13px;
  }

  .cz-payment-info small {
    font-size: 11px;
  }

  .cz-wallet-details {
    padding: 0 12px 12px;
  }

  .cz-wallet-balance-card {
    padding: 15px;
  }

  .cz-wallet-amount {
    font-size: 22px;
  }

  .cz-wallet-warning,
  .cz-wallet-success {
    padding: 12px;
  }
}
</style>
