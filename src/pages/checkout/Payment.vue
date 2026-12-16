
<script setup lang="ts">
import {openPayment} from '@/mobile/nativePayments'
import { ref, computed, onMounted } from 'vue'
import WalletPayment from '@/components/wallet/WalletPayment.vue'
import { useRoute } from 'vue-router'

import {
  checkout,
  attempts,
  remember
} from '@/services/checkout'

import {
  money,
  errorText
} from '@/services/marketplace'

import '@/components/checkout/checkout.css'

// ==========================================
// STATE
// ==========================================

const route = useRoute()

const data = ref<any>(null)
const providers = ref<any[]>([])

const provider = ref(
  String(route.query.provider || '')
)

const busy = ref(false)
const redirecting = ref(false)

const error = ref('')
const notice = ref('')

const reference = ref('')
const verifyProvider = ref('')

const autoPaymentStarted = ref(false)

// ==========================================
// PAYMENT CALLBACK
// ==========================================

const callback = String(
  route.query.reference ||
  route.query.trxref ||
  route.query.tx_ref ||
  ''
)

const saved = attempts().find(
  (a) => a.reference === callback
)

const id = String(
  route.params.orderId ||
  saved?.order_id ||
  ''
)

// ==========================================
// COMPUTED PROPERTIES
// ==========================================

const order = computed(() => data.value?.order)

const pending = computed(() => {
  return order.value?.status === 'pending_payment'
})

const paid = computed(() => {
  return data.value?.payment?.status === 'success'
})

const cancelled = computed(() => {
  return order.value?.status === 'cancelled'
})

const history = ref(
  attempts().filter((a) => a.order_id === id)
)

const existingAttempt = computed(() => {
  return saved || history.value[0] || null
})

const canPay = computed(() => {
  return (
    !!id &&
    pending.value &&
    !paid.value &&
    !redirecting.value &&
    !!provider.value &&
    providers.value.some(
      (p) => p.code === provider.value
    )
  )
})

const paymentTitle = computed(() => {
  if (paid.value) {
    return 'Payment confirmed'
  }

  if (cancelled.value) {
    return 'Order cancelled'
  }

  if (pending.value) {
    return 'Complete your payment'
  }

  return String(
    order.value?.status || 'Order details'
  ).replaceAll('_', ' ')
})

const paymentIcon = computed(() => {
  if (paid.value) {
    return 'fa-solid fa-check'
  }

  if (cancelled.value) {
    return 'fa-solid fa-xmark'
  }

  if (pending.value) {
    return 'fa-solid fa-credit-card'
  }

  return 'fa-solid fa-circle-info'
})

const gatewayName = computed(() => {
  return (
    providers.value.find(
      (p) => p.code === provider.value
    )?.name ||
    provider.value ||
    'payment gateway'
  )
})

// ==========================================
// REQUEST HANDLER
// ==========================================

async function run(fn: () => Promise<void>) {
  if (busy.value || redirecting.value) return

  busy.value = true
  error.value = ''

  try {
    await fn()
  } catch (e) {
    error.value = errorText(e)

    console.error('[PAYMENT ERROR]', e)
  } finally {
    busy.value = false
  }
}



// ==========================================
// REFRESH ORDER
// ==========================================

async function refresh() {
  if (!id) return

  const response = await checkout.order(id)

  data.value = response

  console.log('[PAYMENT] Order loaded:', {
    orderId: id,
    status: order.value?.status,
    paymentStatus: data.value?.payment?.status
  })
}

// ==========================================
// LOAD PAYMENT PROVIDERS
// ==========================================

async function loadProviders() {
  const response = await checkout.providers()

  providers.value = response.items || []

  if (
    !providers.value.some(
      (p) => p.code === provider.value
    )
  ) {
    provider.value =
      providers.value[0]?.code || ''
  }

  console.log(
    '[PAYMENT] Available gateways:',
    providers.value
  )
}

// ==========================================
// RESTORE PAYMENT ATTEMPT
// ==========================================

function restoreAttempt() {
  const attempt = existingAttempt.value

  if (!attempt) return

  reference.value = attempt.reference
  verifyProvider.value = attempt.provider

  if (
    providers.value.some(
      (p) => p.code === attempt.provider
    )
  ) {
    provider.value = attempt.provider
  }
}

// ==========================================
// VALIDATE PAYMENT URL
// ==========================================

function validatePaymentUrl(
  checkoutUrl: string,
  selectedProvider: string
) {
  const url = new URL(checkoutUrl)

  const allowedHosts: Record<string, string[]> = {
    paystack: [
      'checkout.paystack.com'
    ],

    flutterwave: [
      'checkout.flutterwave.com'
    ]
  }

  if (
    url.protocol !== 'https:' ||
    !allowedHosts[selectedProvider]?.includes(
      url.hostname
    ) ||
    url.username ||
    url.password
  ) {
    throw new Error(
      'Invalid payment gateway URL.'
    )
  }

  return url.href
}

// ==========================================
// INITIALIZE PAYMENT
// ==========================================

async function initializePayment() {
  if (!canPay.value) {
    throw new Error(
      'This order is not currently available for payment.'
    )
  }

  const selectedProvider = provider.value

  const attempt = existingAttempt.value

  const existingProvider =
    attempt?.provider ||
    data.value?.payment?.provider

  // Prevent switching gateways while an existing
  // payment may still be outstanding.

  if (
    existingProvider &&
    existingProvider !== selectedProvider
  ) {
    throw new Error(
      'Please verify your existing payment before changing payment gateways.'
    )
  }

  notice.value = ''

  console.log('[PAYMENT] Initializing payment:', {
    orderId: id,
    provider: selectedProvider
  })

  // The backend is responsible for validating:
  // - Order ownership
  // - Order status
  // - Reservation expiration
  // - Payment provider availability
  // - Payment amount
  // - Existing payment attempts

  let response: any

  try {
    response = await checkout.initialize(
      id,
      selectedProvider
    )
  } catch (e) {
    // Refresh the order if the backend rejects
    // payment initialization.

    try {
      await refresh()
    } catch {
      // Preserve the original payment error.
    }

    throw e
  }

  console.log('[PAYMENT] Initialization result:', {
    status: response.status,
    reference: response.reference,
    hasCheckoutUrl: !!response.checkout_url
  })

  // Save payment attempt before leaving Chopinz.

  if (response.reference) {
    const paymentAttempt = {
      order_id: id,
      provider: selectedProvider,
      reference: response.reference
    }

    remember(paymentAttempt)

    history.value = attempts().filter(
      (a) => a.order_id === id
    )

    reference.value = response.reference

    verifyProvider.value = selectedProvider
  }

  // Do not create another payment if the
  // gateway initialization is uncertain.

  if (!response.checkout_url) {
    notice.value =
      'A payment attempt already exists or its initialization could not be confirmed. Please verify your payment before trying again.'

    return
  }

  const paymentUrl = validatePaymentUrl(
    response.checkout_url,
    selectedProvider
  )

  redirecting.value = true

  notice.value =
    `Redirecting you securely to ${gatewayName.value}...`

  // Redirect to the hosted payment gateway.

  try {
    await openPayment(paymentUrl)
    redirecting.value = false
  } catch (e) {
    redirecting.value = false
    throw e
  }
}

// ==========================================
// MANUAL PAYMENT
// ==========================================

async function pay() {
  await run(async () => {
    await initializePayment()
  })
}

// ==========================================
// VERIFY PAYMENT
// ==========================================

async function verifyRaw() {
  if (!reference.value.trim()) {
    throw new Error(
      'Please enter your payment reference.'
    )
  }

  if (!verifyProvider.value) {
    throw new Error(
      'Please select your payment gateway.'
    )
  }

  notice.value = ''

  const response = await checkout.verify(
    id,
    verifyProvider.value,
    reference.value.trim()
  )

  console.log('[PAYMENT] Verification:', {
    status: response.status
  })

  if (response.status === 'success') {
    notice.value =
      'Your payment has been successfully verified.'
  } else if (response.status === 'review') {
    notice.value =
      'Your payment requires support review. Please do not make another payment.'
  } else {
    notice.value =
      'Your payment has not been confirmed yet. Please check again before making another payment.'
  }

  await refresh()
}

async function verifyPayment() {
  await run(verifyRaw)
}

// ==========================================
// REFRESH PAYMENT STATUS
// ==========================================

async function refreshOrder() {
  await run(async () => {
    notice.value = ''

    await refresh()

    if (paid.value) {
      notice.value =
        'Your payment has been confirmed.'
    } else if (cancelled.value) {
      notice.value =
        'This order has been cancelled.'
    } else {
      notice.value =
        'Your order status has been updated.'
    }
  })
}

// ==========================================
// LOAD PAYMENT PAGE
// ==========================================

async function load() {
  await run(async () => {
    if (!id) return

    await refresh()

    // Returning from Paystack or Flutterwave.
    // Verify before attempting any new payment.

    if (saved && callback) {
      reference.value = saved.reference

      verifyProvider.value = saved.provider

      await verifyRaw()

      return
    }

    // Do not automatically initialize payments
    // from an unmatched gateway callback.

    if (callback) {
      notice.value =
        'Please verify your existing payment using your gateway reference.'

      return
    }

    // No payment initialization is required
    // for completed or cancelled orders.

    if (paid.value || !pending.value) {
      restoreAttempt()
      return
    }

    await loadProviders()

    restoreAttempt()

    if (!providers.value.length) {
      notice.value =
        'No payment gateways are currently available. Please try again later.'

      return
    }

    // Do not automatically start another
    // payment when an attempt already exists.

    if (
      existingAttempt.value ||
      data.value?.payment
    ) {
      return
    }

    // Automatically redirect customers after
    // checkout when a gateway was selected.

    const requestedProvider = String(
      route.query.provider || ''
    )

    if (
      requestedProvider &&
      provider.value === requestedProvider &&
      canPay.value &&
      !autoPaymentStarted.value
    ) {
      autoPaymentStarted.value = true

      await initializePayment()
    }
  })
}

// ==========================================
// CANCEL ORDER
// ==========================================

async function cancel() {
  if (
    existingAttempt.value ||
    data.value?.payment
  ) {
    error.value =
      'A payment attempt exists for this order. Please verify its status before cancelling.'

    return
  }

  const confirmed = window.confirm(
    'Are you sure you want to cancel this unpaid order?'
  )

  if (!confirmed) return

  await run(async () => {
    const response = await checkout.cancel(id)

    notice.value = response.cancelled
      ? 'Your order has been cancelled and the reserved stock has been released.'
      : 'Your order could not be cancelled.'

    await refresh()
  })
}

// ==========================================
// LIFECYCLE
// ==========================================

onMounted(load)
</script>

<template>
  <div class="cz4">

    <!-- PAGE HEADER -->

    <div class="cz4-heading">
      <router-link to="/account/orders">
        <i class="fa-solid fa-arrow-left" />
        My orders
      </router-link>

      <span>
        <i class="fa-solid fa-shield-halved" />
        Secure payment
      </span>
    </div>

    <!-- PAYMENT RECOVERY -->

    <div
      v-if="!id"
      class="cz4-panel cz4-result"
    >
      <div class="cz4-orb">
        <i class="fa-solid fa-circle-info" />
      </div>

      <h1>Find your payment</h1>

      <p>
        We could not match this payment return
        link to a saved payment attempt on
        this device.
      </p>

      <p class="cz4-muted">
        Open your order to verify your payment
        using your gateway reference.
      </p>

      <router-link
        class="cz4-btn"
        to="/account/orders"
      >
        View my orders
        <i class="fa-solid fa-arrow-right" />
      </router-link>
    </div>

    <!-- ERROR MESSAGE -->

    <p
      v-if="error"
      class="cz4-error"
      role="alert"
    >
      <i class="fa-solid fa-circle-exclamation" />

      {{ error }}

      <button
        :disabled="busy || redirecting"
        @click="load"
      >
        Retry
      </button>
    </p>

    <!-- NOTICE MESSAGE -->

    <p
      v-if="notice"
      class="cz4-notice"
      role="status"
    >
      <i
        :class="
          redirecting
            ? 'fa-solid fa-spinner fa-spin'
            : 'fa-solid fa-circle-info'
        "
      />

      {{ notice }}
    </p>

    <!-- LOADING STATE -->

    <div
      v-if="id && !order"
      class="cz4-panel cz4-result"
    >
      <div class="cz4-orb">
        <i
          :class="
            busy
              ? 'fa-solid fa-spinner fa-spin'
              : 'fa-solid fa-circle-info'
          "
        />
      </div>

      <h2>
        {{
          busy
            ? 'Loading your order...'
            : 'Order unavailable'
        }}
      </h2>

      <p class="cz4-muted">
        {{
          busy
            ? 'Please wait while we retrieve your order.'
            : 'We could not retrieve your order details.'
        }}
      </p>
    </div>

    <!-- ORDER DETAILS -->

    <template v-if="order">

      <!-- PAYMENT SUMMARY -->

      <section
        class="cz4-panel cz4-result cz4-enter"
      >
        <div class="cz4-orb">
          <i :class="paymentIcon" />
        </div>

        <h1>{{ paymentTitle }}</h1>

        <p>{{ order.reference }}</p>

        <strong class="cz4-amount">
          {{ money(order.total_kobo) }}
        </strong>

        <!-- NO BROWSER CLOCK OR COUNTDOWN -->

        <p
          v-if="pending && !paid"
          class="cz4-muted"
        >
          <i class="fa-solid fa-lock" />

          Complete your payment securely using
          your preferred payment gateway.
        </p>

        <p
          v-else-if="paid"
          class="cz4-muted"
        >
          <i class="fa-solid fa-circle-check" />

          Thank you for shopping with Chopinz.
          Your payment has been confirmed.
        </p>

        <p
          v-else-if="cancelled"
          class="cz4-muted"
        >
          This order is no longer available
          for payment. You can continue shopping
          and create a new order.
        </p>
      </section>

      <!-- ORDER AND PAYMENT GRID -->

      <div class="cz4-grid">

        <!-- SELLER ORDERS -->

        <main>

          <section
            v-for="(sellerOrder, index) in data.seller_orders || []"
            :key="sellerOrder.id"
            class="cz4-panel cz4-enter"
          >
            <h2>
              <i class="fa-solid fa-store" />
              Seller order {{ index + 1 }}
            </h2>

            <p class="cz4-muted">
              <i
                :class="
                  sellerOrder.fulfillment_method === 'pickup'
                    ? 'fa-solid fa-bag-shopping'
                    : 'fa-solid fa-truck'
                "
              />

              {{ sellerOrder.fulfillment_method }}

              ·

              {{
                String(sellerOrder.status)
                  .replaceAll('_', ' ')
              }}
            </p>

            <!-- TRACK ORDER -->

            <router-link
              v-if="paid"
              class="cz4-secondary"
              :to="{
                name: 'order-tracking',
                params: {
                  orderId: id,
                  sellerOrderId: sellerOrder.id
                }
              }"
            >
              <i class="fa-solid fa-location-dot" />
              Track this seller order
              <i class="fa-solid fa-arrow-right" />
            </router-link>

            <!-- ORDER ITEMS -->

            <div
              v-for="item in sellerOrder.order_items || []"
              :key="item.id"
              class="cz4-between"
            >
              <span>
                {{ item.quantity }} ×
                {{ item.product_name }}

                <small
                  v-if="item.modifiers_snapshot?.length"
                >
                  {{
                    item.modifiers_snapshot
                      .map((modifier: any) => modifier.name)
                      .join(', ')
                  }}
                </small>
              </span>

              <strong>
                {{ money(item.line_total_kobo) }}
              </strong>
            </div>

            <!-- SUBTOTAL -->

            <div class="cz4-between">
              <span>Subtotal</span>

              <strong>
                {{ money(sellerOrder.subtotal_kobo) }}
              </strong>
            </div>

            <!-- DELIVERY -->

            <div class="cz4-between">
              <span>Delivery</span>

              <strong>
                {{
                  sellerOrder.fulfillment_method === 'pickup'
                    ? 'Free'
                    : money(sellerOrder.delivery_kobo)
                }}
              </strong>
            </div>
          </section>

        </main>

        <!-- PAYMENT SIDEBAR -->

        <aside>

          <!-- CHOOSE PAYMENT GATEWAY -->

          <WalletPayment v-if="pending && !paid" :order-id="id" :total="Number(order.total_kobo)" :disabled="busy || redirecting" @paid="refreshOrder" />
          <section
            v-if="pending && !paid"
            class="cz4-panel cz4-enter"
          >
            <h2>
              <i class="fa-solid fa-wallet" />
              Choose payment
            </h2>

            <p class="cz4-muted">
              Select your preferred payment gateway
              to complete your order.
            </p>

            <!-- NO PROVIDERS -->

            <p
              v-if="!providers.length && !busy"
              class="cz4-muted"
            >
              No payment gateways are currently
              available. Please try again later.
            </p>

            <!-- PROVIDER OPTIONS -->

            <div class="cz4-options">

              <label
                v-for="paymentProvider in providers"
                :key="paymentProvider.code"
                :class="{
                  selected: provider === paymentProvider.code
                }"
              >
                <input
                  v-model="provider"
                  type="radio"
                  :value="paymentProvider.code"
                  :disabled="
                    busy ||
                    redirecting ||
                    (
                      !!existingAttempt &&
                      existingAttempt.provider !== paymentProvider.code
                    ) ||
                    (
                      !!data.payment?.provider &&
                      data.payment.provider !== paymentProvider.code
                    )
                  "
                />

                <span>
                  {{ paymentProvider.name }}
                </span>
              </label>

            </div>

            <!-- EXISTING ATTEMPT WARNING -->

            <p
              v-if="existingAttempt || data.payment"
              class="cz4-muted"
            >
              <i class="fa-solid fa-circle-info" />

              A payment attempt already exists.
              If you have already paid, verify
              your payment before continuing.
            </p>

            <!-- PAYMENT BUTTON -->

            <button
              class="cz4-btn"
              :disabled="
                busy ||
                redirecting ||
                !canPay
              "
              @click="pay"
            >
              <i
                :class="
                  busy || redirecting
                    ? 'fa-solid fa-spinner fa-spin'
                    : 'fa-solid fa-lock'
                "
              />

              {{
                redirecting
                  ? `Redirecting to ${gatewayName}...`
                  : busy
                    ? 'Please wait...'
                    : 'Continue to secure payment'
              }}

              <i
                v-if="!busy && !redirecting"
                class="fa-solid fa-arrow-right"
              />
            </button>

            <!-- CANCEL ORDER -->

            <button
              v-if="!existingAttempt && !data.payment"
              class="cz4-secondary"
              :disabled="busy || redirecting"
              @click="cancel"
            >
              Cancel unpaid order
            </button>

            <!-- SECURITY MESSAGE -->

            <p class="cz4-muted">
              <i class="fa-solid fa-shield-halved" />

              Payments are processed securely by
              your selected payment provider.
            </p>
          </section>

          <!-- PAYMENT VERIFICATION -->

          <section
            v-if="!paid"
            class="cz4-panel cz4-fields cz4-enter"
          >
            <h2>
              <i class="fa-solid fa-circle-check" />
              Already paid?
            </h2>

            <p class="cz4-muted">
              Verify an existing payment using
              your payment gateway reference.
            </p>

            <label>
              Gateway

              <select
                v-model="verifyProvider"
                :disabled="busy || redirecting"
              >
                <option value="">
                  Select gateway
                </option>

                <option value="paystack">
                  Paystack
                </option>

                <option value="flutterwave">
                  Flutterwave
                </option>
              </select>
            </label>

            <label>
              Payment reference

              <input
                v-model="reference"
                placeholder="Enter gateway reference"
                :disabled="busy || redirecting"
              />
            </label>

            <button
              class="cz4-btn"
              :disabled="
                busy ||
                redirecting ||
                !reference.trim() ||
                !verifyProvider
              "
              @click="verifyPayment"
            >
              <i
                :class="
                  busy
                    ? 'fa-solid fa-spinner fa-spin'
                    : 'fa-solid fa-shield-halved'
                "
              />

              Verify payment
            </button>
          </section>

          <!-- SUCCESSFUL PAYMENT -->

          <section
            v-if="paid"
            class="cz4-panel cz4-enter"
          >
            <h2>
              <i class="fa-solid fa-circle-check" />
              Payment successful
            </h2>

            <p class="cz4-muted">
              Your order has been received.
              You can track the progress of
              each seller order.
            </p>

            <div class="cz4-between">
              <span>Amount paid</span>

              <strong>
                {{
                  money(
                    data.payment?.amount_kobo ||
                    order.total_kobo
                  )
                }}
              </strong>
            </div>

            <div class="cz4-between">
              <span>Payment gateway</span>

              <strong>
                {{ data.payment?.provider }}
              </strong>
            </div>

            <router-link
              class="cz4-btn"
              to="/account/orders"
            >
              <i class="fa-solid fa-box" />
              View my orders
            </router-link>
          </section>

          <router-link
  v-if="
    ['success', 'partially_refunded', 'refunded']
      .includes(data?.payment?.status)
  "
  class="cz4-secondary"
  :to="{
    name: 'customer-refunds',
    params: {
      orderId: id
    }
  }"
>
  <i class="fa-solid fa-rotate-left" />

  Refunds & Requests

  <i class="fa-solid fa-arrow-right" />
</router-link>

          <!-- REFRESH ORDER -->

          <button
            class="cz4-secondary"
            :disabled="busy || redirecting"
            @click="refreshOrder"
          >
            <i
              :class="
                busy
                  ? 'fa-solid fa-spinner fa-spin'
                  : 'fa-solid fa-rotate-right'
              "
            />

            Refresh order status
          </button>

          <!-- CONTINUE SHOPPING -->

          <router-link
            v-if="!redirecting"
            class="cz4-secondary"
            to="/products"
          >
            <i class="fa-solid fa-bag-shopping" />

            Continue shopping

            <i class="fa-solid fa-arrow-right" />
          </router-link>

        </aside>
      </div>
    </template>
  </div>
</template>
