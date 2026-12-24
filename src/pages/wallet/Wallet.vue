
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

import { openPayment } from '@/mobile/nativePayments'
import { checkout } from '@/services/checkout'
import { wallet } from '@/services/wallet'
import { money, errorText } from '@/services/marketplace'

import './wallet.css'

const route = useRoute()

const root = ref<HTMLElement | null>(null)
const balanceCard = ref<HTMLElement | null>(null)
const amountInput = ref<HTMLInputElement | null>(null)
const transactionList = ref<HTMLElement | null>(null)

const data = ref<any>()
const rows = ref<any[]>([])
const total = ref(0)
const page = ref(1)

const amount = ref('')
const provider = ref('paystack')

const busy = ref(false)
const loading = ref(true)
const error = ref('')
const notice = ref('')
const show = ref(true)

const displayedBalance = ref(0)

const gateways = ref<{
  title: string
  value: string
}[]>([])

const presets = [1000, 5000, 10000, 20000]
const pageSize = 25

let disposed = false
let entranceContext: gsap.Context | undefined
let transactionContext: gsap.Context | undefined
let balanceTween: gsap.core.Tween | undefined

/* ==========================================
   COMPUTED VALUES
========================================== */

const settings = computed(() =>
  data.value?.settings
)

const balance = computed(() =>
  Number(data.value?.balance_kobo || 0)
)

const minimum = computed(() =>
  Number(settings.value?.minimum_kobo || 0)
)

const maximum = computed(() =>
  Number(settings.value?.maximum_kobo || 0)
)

const fundingEnabled = computed(() =>
  settings.value?.enabled === true
)

const amountKobo = computed(() => {
  const value = amount.value.trim()

  if (!/^\d+(\.\d{1,2})?$/.test(value)) {
    return 0
  }

  const result = Math.round(Number(value) * 100)

  return Number.isSafeInteger(result)
    ? result
    : 0
})

const amountError = computed(() => {
  if (!amount.value.trim()) return ''

  if (amountKobo.value <= 0) {
    return 'Enter a valid funding amount.'
  }

  if (
    minimum.value &&
    amountKobo.value < minimum.value
  ) {
    return `Minimum funding amount is ${money(minimum.value)}.`
  }

  if (
    maximum.value &&
    amountKobo.value > maximum.value
  ) {
    return `Maximum funding amount is ${money(maximum.value)}.`
  }

  return ''
})

const canFund = computed(() =>
  !busy.value &&
  !loading.value &&
  fundingEnabled.value &&
  !!provider.value &&
  gateways.value.some(
    gateway => gateway.value === provider.value
  ) &&
  amountKobo.value > 0 &&
  !amountError.value
)

const totalPages = computed(() =>
  Math.max(1, Math.ceil(total.value / pageSize))
)

const reference = computed(() =>
  String(
    route.query.reference ||
    route.query.trxref ||
    route.query.tx_ref ||
    ''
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

    timeline.from('.cw-balance', {
      opacity: 0,
      y: 22,
      scale: 0.97,
      duration: 0.55,
      clearProps: 'opacity,transform'
    })

    .from(
      '.cw-balance-content > *',
      {
        opacity: 0,
        y: 10,
        duration: 0.4,
        stagger: 0.08,
        clearProps: 'opacity,transform'
      },
      '-=0.3'
    )

    .from(
      '.cw-funding',
      {
        opacity: 0,
        y: 20,
        duration: 0.5,
        clearProps: 'opacity,transform'
      },
      '-=0.25'
    )

    .from(
      '.cw-preset',
      {
        opacity: 0,
        y: 10,
        scale: 0.94,
        duration: 0.35,
        stagger: 0.045,
        clearProps: 'opacity,transform'
      },
      '-=0.25'
    )

    .from(
      '.cw-transactions',
      {
        opacity: 0,
        y: 20,
        duration: 0.5,
        clearProps: 'opacity,transform'
      },
      '-=0.25'
    )
  }, root.value)
}

async function animateTransactions() {
  await nextTick()

  if (
    disposed ||
    !transactionList.value ||
    reducedMotion()
  ) return

  transactionContext?.revert()

  transactionContext = gsap.context(() => {
    const elements =
      transactionList.value?.querySelectorAll('.cw-row')

    if (!elements?.length) return

    gsap.from(elements, {
      opacity: 0,
      y: 12,
      duration: 0.4,
      stagger: 0.055,
      ease: 'power2.out',
      clearProps: 'opacity,transform'
    })
  }, transactionList.value)
}

function animatePress(event: PointerEvent) {
  if (reducedMotion()) return

  const element = event.currentTarget as HTMLElement

  if (
    element instanceof HTMLButtonElement &&
    element.disabled
  ) return

  gsap.fromTo(
    element,
    { scale: 0.94 },
    {
      scale: 1,
      duration: 0.35,
      ease: 'back.out(1.8)',
      overwrite: true,
      clearProps: 'transform'
    }
  )
}

/* ==========================================
   ANIMATED WALLET BALANCE
========================================== */

watch(balance, (value) => {
  balanceTween?.kill()

  if (reducedMotion() || !show.value) {
    displayedBalance.value = value
    return
  }

  const counter = {
    value: displayedBalance.value
  }

  balanceTween = gsap.to(counter, {
    value,
    duration: 0.9,
    ease: 'power3.out',

    onUpdate: () => {
      displayedBalance.value =
        Math.round(counter.value)
    },

    onComplete: () => {
      displayedBalance.value = value
    }
  })
})

async function toggleBalance() {
  show.value = !show.value

  balanceTween?.kill()
  displayedBalance.value = balance.value

  await nextTick()

  if (reducedMotion() || disposed) return

  const element =
    balanceCard.value?.querySelector('.cw-balance-value')

  if (element) {
    gsap.fromTo(
      element,
      { opacity: 0.3, y: 5 },
      {
        opacity: 1,
        y: 0,
        duration: 0.3,
        clearProps: 'opacity,transform'
      }
    )
  }
}

/* ==========================================
   LOAD WALLET DATA
========================================== */

async function loadGateways() {
  const response = await checkout.providers()

  gateways.value = (response.items || [])
    .filter((item: any) =>
      ['paystack', 'flutterwave'].includes(item.code) &&
      item.enabled !== false &&
      item.is_enabled !== false
    )
    .map((item: any) => ({
      title: item.name,
      value: item.code
    }))

  if (
    !gateways.value.some(
      gateway => gateway.value === provider.value
    )
  ) {
    provider.value = gateways.value[0]?.value || ''
  }
}

async function loadTransactions(target = page.value) {
  const response = await wallet.transactions(target)

  if (disposed) return

  transactionContext?.revert()

  rows.value = response.items || []
  total.value = response.total || 0
  page.value = target

  await animateTransactions()
}

async function load() {
  const [walletData] = await Promise.all([
    wallet.balance(),
    loadTransactions(),
    loadGateways()
  ])

  if (!disposed) {
    data.value = walletData
  }
}

/* ==========================================
   REQUEST GUARD
========================================== */

async function run(fn: () => Promise<void>) {
  if (busy.value || disposed) return

  busy.value = true
  error.value = ''

  try {
    await fn()
  } catch (e) {
    if (!disposed) {
      error.value = errorText(e)
    }
  } finally {
    busy.value = false
  }
}

/* ==========================================
   FUND WALLET
========================================== */

function selectAmount(value: number) {
  amount.value = String(value)
}

function presetDisabled(value: number) {
  const kobo = value * 100

  return (
    busy.value ||
    loading.value ||
    !fundingEnabled.value ||
    (minimum.value > 0 && kobo < minimum.value) ||
    (maximum.value > 0 && kobo > maximum.value)
  )
}

async function fund() {
  if (!canFund.value) return

  await run(async () => {
    notice.value = ''

    const result = await wallet.fund(
      amountKobo.value,
      provider.value
    )

    if (!result.checkout_url) {
      throw Error('Payment link is unavailable.')
    }

    await openPayment(result.checkout_url)
  })
}

/* ==========================================
   PAYMENT VERIFICATION
========================================== */

async function verify() {
  await run(async () => {
    if (reference.value) {
      const result = await wallet.verify(
        reference.value,
        route.query.transaction_id
          ? String(route.query.transaction_id)
          : undefined
      )

      notice.value =
        result.status === 'success'
          ? 'Wallet funded successfully.'
          : 'Payment is not confirmed yet. Retry verification.'
    }

    await load()
  })
}

async function refreshWallet() {
  await run(load)
}

async function changePage(target: number) {
  if (
    target < 1 ||
    target > totalPages.value ||
    target === page.value
  ) return

  await run(async () => {
    await loadTransactions(target)
  })
}

/* ==========================================
   TRANSACTION HELPERS
========================================== */

function transactionTitle(row: any) {
  const labels: Record<string, string> = {
    funding: 'Wallet funding',
    wallet_funding: 'Wallet funding',
    topup: 'Wallet top-up',
    top_up: 'Wallet top-up',
    payment: 'Order payment',
    order_payment: 'Order payment',
    refund: 'Refund',
    adjustment: 'Balance adjustment'
  }

  const kind = String(row.kind || 'Transaction')

  return labels[kind] ||
    kind.replaceAll('_', ' ')
}

function transactionDate(value: string) {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return ''

  return new Intl.DateTimeFormat('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(date)
}

function isCredit(row: any) {
  return Number(row.amount_kobo) > 0
}

/* ==========================================
   LIFECYCLE
========================================== */

onMounted(async () => {
  await nextTick()

  if (disposed) return

  animateEntrance()

  try {
    await verify()
  } finally {
    loading.value = false
  }
})

watch(reference, async (value, previous) => {
  if (
    value &&
    value !== previous &&
    !loading.value &&
    !busy.value
  ) {
    await verify()
  }
})

onBeforeUnmount(() => {
  disposed = true

  entranceContext?.revert()
  transactionContext?.revert()
  balanceTween?.kill()

  if (root.value) {
    gsap.killTweensOf(
      root.value.querySelectorAll('*')
    )
  }
})
</script>

<template>
  <main ref="root" class="cz-wallet">

    <!-- WALLET BALANCE: FIRST ELEMENT -->

    <section
      ref="balanceCard"
      class="cw-balance"
      aria-label="Wallet balance"
    >

      <div class="cw-card-orb cw-orb-one" />
      <div class="cw-card-orb cw-orb-two" />
      <div class="cw-card-orb cw-orb-three" />
      <div class="cw-card-pattern" />

      <div class="cw-balance-content">

        <div class="cw-card-top">

          <span class="cw-card-brand">
            <i class="fa-solid fa-wallet" />
            CHOPINZ WALLET
          </span>

          <button
            type="button"
            class="cw-refresh"
            :disabled="busy"
            aria-label="Refresh wallet"
            @click="refreshWallet"
            @pointerdown="animatePress"
          >
            <i
              :class="[
                'fa-solid fa-rotate-right',
                { 'fa-spin': busy }
              ]"
            />
          </button>

        </div>

        <div class="cw-balance-main">

          <div class="cw-balance-label">

            <span>Available balance</span>

            <button
              type="button"
              class="cw-eye"
              :aria-label="
                show ? 'Hide balance' : 'Show balance'
              "
              @click="toggleBalance"
            >
              <i
                :class="[
                  'fa-solid',
                  show ? 'fa-eye' : 'fa-eye-slash'
                ]"
              />
            </button>

          </div>

          <div
            v-if="loading"
            class="cw-balance-skeleton"
          />

          <h1 v-else class="cw-balance-value">
            {{
              !show
                ? '••••••••'
                : data
                  ? money(displayedBalance)
                  : 'Unavailable'
            }}
          </h1>

        </div>

        <div class="cw-card-footer">

          <span>NGN · Nigerian Naira</span>

          <div class="cw-card-secure">
            <i class="fa-solid fa-shield-halved" />
            <span>Wallet</span>
          </div>

        </div>

      </div>

    </section>

    <!-- ERROR AND PAYMENT NOTICES -->

    <div
      v-if="error"
      class="cw-alert cw-alert-error"
      role="alert"
    >
      <i class="fa-solid fa-circle-exclamation" />

      <div>
        <strong>Something went wrong</strong>
        <p>{{ error }}</p>
      </div>

      <button
        type="button"
        :disabled="busy"
        @click="verify"
      >
        Retry
      </button>
    </div>

    <div
      v-if="notice"
      class="cw-alert"
      role="status"
    >
      <i class="fa-solid fa-circle-info" />
      <p>{{ notice }}</p>

      <button
        type="button"
        aria-label="Dismiss notification"
        @click="notice = ''"
      >
        <i class="fa-solid fa-xmark" />
      </button>
    </div>

    <!-- WALLET FUNDING -->

    <section class="cw-panel cw-funding">

      <div class="cw-panel-heading">

        <div class="cw-panel-icon">
          <i class="fa-solid fa-plus" />
        </div>

        <div class="cw-panel-copy">
          <h2>Add money</h2>
          <p>Top up and shop across Chopinz.</p>
        </div>

      </div>

      <div
        v-if="!loading && !fundingEnabled"
        class="cw-unavailable"
      >
        <i class="fa-solid fa-circle-info" />
        Wallet funding is currently unavailable.
      </div>

      <form
        class="cw-funding-form"
        @submit.prevent="fund"
      >

        <div class="cw-field">

          <span class="cw-field-label">
            Quick amounts
          </span>

          <div class="cw-presets">

            <button
              v-for="preset in presets"
              :key="preset"
              type="button"
              class="cw-preset"
              :class="{
                'is-selected': amountKobo === preset * 100
              }"
              :aria-pressed="amountKobo === preset * 100"
              :disabled="presetDisabled(preset)"
              @click="selectAmount(preset)"
              @pointerdown="animatePress"
            >
              ₦{{ preset.toLocaleString('en-NG') }}
            </button>

          </div>

        </div>

        <!-- CUSTOM AMOUNT -->

        <div class="cw-field">

          <label
            for="wallet-amount"
            class="cw-field-label"
          >
            Amount to fund
          </label>

          <div
            class="cw-amount-field"
            :class="{
              'cw-field-invalid': !!amountError
            }"
          >

            <span class="cw-currency">₦</span>

            <input
              id="wallet-amount"
              ref="amountInput"
              v-model="amount"
              type="text"
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              :disabled="busy || !fundingEnabled"
              :aria-invalid="!!amountError"
              aria-describedby="wallet-amount-help"
              required
            />

            <span class="cw-currency-code">
              NGN
            </span>

          </div>

          <small
            id="wallet-amount-help"
            :class="{
              'cw-validation-error': !!amountError
            }"
            class="cw-field-help"
          >
            {{
              amountError ||
              (
                minimum && maximum
                  ? `${money(minimum)} – ${money(maximum)}`
                  : minimum
                    ? `Minimum ${money(minimum)}`
                    : 'Enter your preferred amount.'
              )
            }}
          </small>

        </div>

        <!-- PAYMENT GATEWAY -->

        <div class="cw-field">

          <label
            for="wallet-gateway"
            class="cw-field-label"
          >
            Payment gateway
          </label>

          <v-select
            id="wallet-gateway"
            v-model="provider"
            :items="gateways"
            item-title="title"
            item-value="value"
            variant="outlined"
            density="comfortable"
            color="#00532d"
            base-color="#718278"
            bg-color="white"
            rounded="lg"
            hide-details
            class="cw-gateway-select"
            :disabled="
              busy ||
              loading ||
              !fundingEnabled ||
              !gateways.length
            "
          >

            <template #prepend-inner>
              <i class="fa-solid fa-credit-card cw-gateway-icon" />
            </template>

          </v-select>

          <small
            v-if="!loading && !gateways.length"
            class="cw-field-help"
          >
            No funding gateways are currently available.
          </small>

        </div>

        <!-- FUND BUTTON -->

        <button
          type="submit"
          class="cw-primary"
          :disabled="!canFund"
          @pointerdown="animatePress"
        >

          <i
            :class="[
              'fa-solid',
              busy ? 'fa-spinner fa-spin' : 'fa-lock'
            ]"
          />

          <span>
            {{
              busy
                ? 'Please wait...'
                : amountKobo > 0
                  ? `Fund ${money(amountKobo)}`
                  : 'Continue to payment'
            }}
          </span>

          <i class="fa-solid fa-arrow-right" />

        </button>

        <div class="cw-payment-note">
          <i class="fa-solid fa-shield-halved" />
          Secure payment through your selected gateway.
        </div>

      </form>

      <button
        v-if="reference"
        type="button"
        class="cw-verify-button"
        :disabled="busy"
        @click="verify"
      >
        <i class="fa-solid fa-rotate-right" />
        Retry payment verification
      </button>

    </section>

    <!-- TRANSACTION HISTORY -->

    <section class="cw-panel cw-transactions">

      <div class="cw-panel-heading">

        <div class="cw-panel-icon">
          <i class="fa-solid fa-clock-rotate-left" />
        </div>

        <div class="cw-panel-copy">
          <h2>Transactions</h2>
          <p>Your recent wallet activity.</p>
        </div>

        <span class="cw-transaction-count">
          {{ total }}
        </span>

      </div>

      <!-- LOADING STATE -->

      <div
        v-if="loading"
        class="cw-skeleton-list"
      >

        <div
          v-for="i in 3"
          :key="i"
          class="cw-transaction-skeleton"
        />

      </div>

      <!-- EMPTY STATE -->

      <div
        v-else-if="!rows.length"
        class="cw-empty"
      >

        <div class="cw-empty-icon">
          <i class="fa-solid fa-receipt" />
        </div>

        <h3>No transactions yet</h3>

        <p>
          Your wallet activity will appear here
          when you make your first transaction.
        </p>

      </div>

      <!-- TRANSACTION LIST -->

      <div
        v-else
        ref="transactionList"
        class="cw-transaction-list"
      >

        <article
          v-for="row in rows"
          :key="row.id"
          class="cw-row"
        >

          <div
            class="cw-transaction-icon"
            :class="{
              'cw-transaction-credit': isCredit(row)
            }"
          >

            <i
              :class="[
                'fa-solid',
                isCredit(row)
                  ? 'fa-arrow-down'
                  : 'fa-arrow-up'
              ]"
            />

          </div>

          <div class="cw-transaction-details">

            <h3>{{ transactionTitle(row) }}</h3>

            <small>
              {{ transactionDate(row.created_at) }}
            </small>

            <small
              v-if="row.reference"
              class="cw-reference"
              :title="row.reference"
            >
              Ref: {{ row.reference }}
            </small>

          </div>

          <strong
            class="cw-transaction-amount"
            :class="{
              'cw-credit': isCredit(row)
            }"
          >
            {{ isCredit(row) ? '+' : '' }}{{ money(row.amount_kobo) }}
          </strong>

        </article>

      </div>

      <!-- PAGINATION -->

      <div
        v-if="totalPages > 1"
        class="cw-pagination"
      >

        <button
          type="button"
          :disabled="busy || page <= 1"
          aria-label="Previous transactions page"
          @click="changePage(page - 1)"
        >
          <i class="fa-solid fa-chevron-left" />
        </button>

        <span>
          Page <strong>{{ page }}</strong>
          of {{ totalPages }}
        </span>

        <button
          type="button"
          :disabled="busy || page >= totalPages"
          aria-label="Next transactions page"
          @click="changePage(page + 1)"
        >
          <i class="fa-solid fa-chevron-right" />
        </button>

      </div>

    </section>

  </main>
</template>
