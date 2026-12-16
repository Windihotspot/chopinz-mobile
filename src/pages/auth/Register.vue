<script setup lang="ts">
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'

import { useRoute, useRouter } from 'vue-router'
import axios from 'axios'
import AOS from 'aos'

import AuthService from '@/services/auth.service'
import logo from '@/assets/logo.png'

type AccountType = 'customer' | 'seller'

const router = useRouter()
const route = useRoute()

const currentStep = ref(1)
const totalSteps = 4

const loading = ref(false)
const errorMessage = ref('')
const successMessage = ref('')
const registered = ref(false)

const showPassword = ref(false)
const showConfirmPassword = ref(false)

const direction = ref('forward')
const activeSlide = ref(0)

const form = reactive({
  account_type: (route.meta.accountType === 'seller' || route.query.type === 'seller'
    ? 'seller'
    : 'customer') as AccountType,

  full_name: '',
  email: '',
  phone: '',
  password: '',
  confirm_password: '',
  accepted_terms: false
})

const accountTypes = [
  {
    value: 'customer' as AccountType,
    title: 'Shop on Chopinz',
    description: 'Discover your favourite stores and shop everyday essentials.',
    icon: 'fa-solid fa-bag-shopping'
  },
  {
    value: 'seller' as AccountType,
    title: 'Sell on Chopinz',
    description: 'Bring your business online and reach more customers.',
    icon: 'fa-solid fa-store'
  }
]

const slides = [
  {
    image:
      'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1200&q=85',

    label: 'SHOP SMARTER',

    title: 'Everything you love, closer to you.',

    description: 'Discover local stores, fresh groceries and everyday essentials in one place.'
  },
  {
    image:
      'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=85',

    label: 'DISCOVER MORE',

    title: 'Your favourite flavours. Delivered.',

    description: 'Explore restaurants and local businesses from the comfort of your home.'
  },
  {
    image:
      'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=1200&q=85',

    label: 'GROW WITH CHOPINZ',

    title: 'Big opportunities for local businesses.',

    description: 'Connect with more customers and take your business to the next level.'
  }
]

const currentSlide = computed(() => slides[activeSlide.value])

const stepContent = computed(() => {
  switch (currentStep.value) {
    case 1:
      return {
        title: 'Welcome to Chopinz.',
        subtitle: 'How would you like to get started?'
      }

    case 2:
      return {
        title: "Let's get to know you.",
        subtitle: 'Tell us a little about yourself.'
      }

    case 3:
      return {
        title: 'How can we reach you?',
        subtitle: 'Enter your contact information to continue.'
      }

    default:
      return {
        title: 'Secure your account.',
        subtitle: 'Create a password to keep your account safe.'
      }
  }
})

const passwordRules = computed(() => [
  {
    label: 'At least 8 characters',
    passed: form.password.length >= 8
  },
  {
    label: 'One uppercase letter',
    passed: /[A-Z]/.test(form.password)
  },
  {
    label: 'One number',
    passed: /\d/.test(form.password)
  },
  {
    label: 'One special character',
    passed: /[^a-zA-Z0-9]/.test(form.password)
  }
])

const passwordStrength = computed(() => passwordRules.value.filter((rule) => rule.passed).length)

const strengthLabel = computed(() => {
  if (!form.password) return ''
  if (passwordStrength.value <= 1) return 'Weak'
  if (passwordStrength.value === 2) return 'Fair'
  if (passwordStrength.value === 3) return 'Good'
  return 'Strong'
})

const strengthColor = computed(() => {
  if (passwordStrength.value <= 1) return '#EF4444'
  if (passwordStrength.value === 2) return '#F59E0B'
  if (passwordStrength.value === 3) return '#65A30D'
  return '#00B52D'
})

const validEmail = computed(() => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))

const validPhone = computed(() => {
  if (!form.phone.trim()) return true

  const normalized = form.phone.replace(/[\s()-]/g, '')

  return /^\+?\d{7,15}$/.test(normalized)
})

const canContinue = computed(() => {
  if (loading.value || registered.value) return false

  switch (currentStep.value) {
    case 1:
      return Boolean(form.account_type)

    case 2:
      return form.full_name.trim().length >= 2

    case 3:
      return validEmail.value && validPhone.value

    case 4:
      return (
        form.password.length >= 8 && form.password === form.confirm_password && form.accepted_terms
      )

    default:
      return false
  }
})

const transitionName = computed(() =>
  direction.value === 'forward' ? 'step-forward' : 'step-backward'
)

const loginRoute = computed(() => ({
  name: form.account_type === 'seller' ? 'seller-login' : 'login'
}))

let slideTimer: ReturnType<typeof setInterval> | undefined

function changeSlide(index: number) {
  activeSlide.value = index
}

function clearMessages() {
  errorMessage.value = ''
  successMessage.value = ''
}

function nextStep() {
  if (!canContinue.value) return

  clearMessages()

  if (currentStep.value < totalSteps) {
    direction.value = 'forward'
    currentStep.value++
  } else {
    registerAccount()
  }
}

function previousStep() {
  if (loading.value) return

  clearMessages()

  if (registered.value) {
    router.push(loginRoute.value)
    return
  }

  if (currentStep.value === 1) {
    router.push('/')
    return
  }

  direction.value = 'backward'
  currentStep.value--
}

function getErrorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const response = error.response?.data

    if (error.response?.status === 409) {
      return 'An account with this email already exists. Please sign in.'
    }

    if (typeof response?.message === 'string') {
      return response.message
    }

    if (typeof response?.error === 'string') {
      return response.error
    }

    if (!error.response) {
      return 'Unable to connect. Please check your internet connection.'
    }
  }

  return 'Something went wrong. Please try again.'
}

async function registerAccount() {
  if (!canContinue.value) return

  loading.value = true
  clearMessages()

  const email = form.email.trim().toLowerCase()
  const password = form.password

  try {
    const response = await AuthService.register({
      full_name: form.full_name.trim(),
      email,
      password,
      ...(form.phone.trim()
        ? {
            phone: form.phone.replace(/[\s()-]/g, '')
          }
        : {})
    })

    if (!response.success) {
      throw new Error(response.message)
    }

    registered.value = true

    successMessage.value = 'Your Chopinz account has been created successfully.'

    await router.replace({
      name: form.account_type === 'seller' ? 'seller-login' : 'login',
      query: {
        registered: 'true'
      }
    })
  } catch (error) {
    errorMessage.value = registered.value
      ? 'Your account has been created. Please continue to sign in.'
      : getErrorMessage(error)
  } finally {
    loading.value = false

    if (registered.value) {
      form.password = ''
      form.confirm_password = ''
    }
  }
}
onMounted(() => {
  AOS.refresh()

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  if (!reducedMotion) {
    slideTimer = setInterval(() => {
      activeSlide.value = (activeSlide.value + 1) % slides.length
    }, 6500)
  }
})

onUnmounted(() => {
  if (slideTimer) {
    clearInterval(slideTimer)
  }
})
</script>

<template>
  <div class="register-layout">
    <!-- Desktop promotional panel -->
    <aside class="promo-panel">
      <Transition name="image-fade" mode="out-in">
        <img :key="currentSlide.image" :src="currentSlide.image" alt="" class="promo-image" />
      </Transition>

      <div class="promo-overlay"></div>

      <!-- Logo cutout -->
      <div class="brand-cutout">
        <router-link to="/">
          <img :src="logo" alt="Chopinz" class="brand-logo" />
        </router-link>
      </div>

      <!-- Slideshow progress -->
      <div class="slide-progress">
        <button
          v-for="(_, index) in slides"
          :key="index"
          type="button"
          :aria-label="`Show promotional slide ${index + 1}`"
          :aria-pressed="activeSlide === index"
          class="slide-track"
          @click="changeSlide(index)"
        >
          <span :class="{ active: activeSlide === index }"></span>
        </button>
      </div>

      <!-- Promotional text -->
      <div class="promo-content">
        <Transition name="promo-text" mode="out-in">
          <div :key="activeSlide">
            <div class="promo-label">
              <span></span>
              {{ currentSlide.label }}
            </div>

            <h1>
              {{ currentSlide.title }}
            </h1>

            <p>
              {{ currentSlide.description }}
            </p>
          </div>
        </Transition>

        <div class="promo-footer">
          <span> © Chopinz {{ new Date().getFullYear() }} </span>

          <router-link to="/help"> Help Centre </router-link>

          <router-link to="/terms"> Terms of Service </router-link>
        </div>
      </div>
    </aside>

    <!-- Registration content -->
    <main class="registration-panel">
      <!-- Header -->
      <header class="registration-header">
        <div class="header-left">
          <button
            type="button"
            class="back-button"
            :disabled="loading"
            :aria-label="currentStep === 1 ? 'Close' : 'Go back'"
            @click="previousStep"
          >
            <i :class="currentStep === 1 ? 'fa-solid fa-xmark' : 'fa-solid fa-arrow-left'"></i>
          </button>

          <div class="header-title">
            Get started

            <span class="desktop-step"> · {{ currentStep }} of {{ totalSteps }} </span>
          </div>
        </div>

        <!-- Segmented progress -->
        <div
          class="step-progress"
          role="progressbar"
          aria-label="Registration progress"
          :aria-valuenow="currentStep"
          :aria-valuemin="1"
          :aria-valuemax="totalSteps"
        >
          <div v-for="step in totalSteps" :key="step" class="step-track">
            <span
              :class="{
                completed: step < currentStep,
                current: step === currentStep
              }"
            ></span>
          </div>
        </div>

        <div class="header-language">
          <i class="fa-solid fa-globe"></i>
          English (NG)
        </div>
      </header>

      <!-- Main form -->
      <div class="registration-body">
        <div class="form-container" data-aos="fade-up" data-aos-duration="600">
          <!-- Mobile logo -->
          <router-link to="/" class="mobile-brand">
            <img :src="logo" alt="Chopinz" />
          </router-link>

          <form @submit.prevent="nextStep">
            <Transition :name="transitionName" mode="out-in">
              <div :key="currentStep">
                <!-- Step heading -->
                <div class="step-heading">
                  <div class="step-eyebrow">STEP {{ currentStep }} OF {{ totalSteps }}</div>

                  <h2>
                    {{ stepContent.title }}
                  </h2>

                  <p>
                    {{ stepContent.subtitle }}
                  </p>
                </div>

                <!-- STEP 1: Account type -->
                <div v-if="currentStep === 1" class="account-options">
                  <button
                    v-for="account in accountTypes"
                    :key="account.value"
                    type="button"
                    class="account-option"
                    :class="{
                      selected: form.account_type === account.value
                    }"
                    :aria-pressed="form.account_type === account.value"
                    @click="form.account_type = account.value"
                  >
                    <div class="account-icon">
                      <i :class="account.icon"></i>
                    </div>

                    <div class="account-copy">
                      <h3>{{ account.title }}</h3>
                      <p>{{ account.description }}</p>
                    </div>

                    <div class="account-radio">
                      <i v-if="form.account_type === account.value" class="fa-solid fa-check"></i>
                    </div>
                  </button>

                  <div class="information-note">
                    <i class="fa-solid fa-circle-info"></i>

                    <p>
                      One Chopinz account lets you shop and manage businesses whenever you're ready.
                    </p>
                  </div>
                </div>

                <!-- STEP 2: Personal information -->
                <div v-else-if="currentStep === 2" class="fields">
                  <div class="field-group">
                    <label for="full-name"> Full name </label>

                    <div class="input-wrapper">
                      <i class="fa-regular fa-user"></i>

                      <input
                        id="full-name"
                        v-model="form.full_name"
                        type="text"
                        placeholder="Enter your full name"
                        autocomplete="name"
                        maxlength="150"
                        required
                      />
                    </div>

                    <small> Enter your first and last name. </small>
                  </div>
                </div>

                <!-- STEP 3: Contact information -->
                <div v-else-if="currentStep === 3" class="fields">
                  <div class="field-group">
                    <label for="email"> Email address </label>

                    <div class="input-wrapper">
                      <i class="fa-regular fa-envelope"></i>

                      <input
                        id="email"
                        v-model.trim="form.email"
                        type="email"
                        placeholder="you@example.com"
                        autocomplete="email"
                        required
                      />
                    </div>

                    <small v-if="form.email && !validEmail" class="validation-error">
                      Please enter a valid email address.
                    </small>
                  </div>

                  <div class="field-group">
                    <label for="phone">
                      Phone number
                      <span class="optional"> (Optional) </span>
                    </label>

                    <div class="input-wrapper">
                      <i class="fa-solid fa-phone"></i>

                      <input
                        id="phone"
                        v-model="form.phone"
                        type="tel"
                        placeholder="+234 800 000 0000"
                        autocomplete="tel"
                        maxlength="30"
                      />
                    </div>

                    <small v-if="!validPhone" class="validation-error">
                      Please enter a valid phone number.
                    </small>

                    <small v-else> Include your country dialling code. </small>
                  </div>
                </div>

                <!-- STEP 4: Password -->
                <div v-else class="fields">
                  <div class="field-group">
                    <label for="password"> Password </label>

                    <div class="input-wrapper">
                      <i class="fa-solid fa-lock"></i>

                      <input
                        id="password"
                        v-model="form.password"
                        :type="showPassword ? 'text' : 'password'"
                        placeholder="Create a password"
                        autocomplete="new-password"
                        minlength="8"
                        :disabled="registered"
                        required
                      />

                      <button
                        type="button"
                        class="password-toggle"
                        :aria-label="showPassword ? 'Hide password' : 'Show password'"
                        @click="showPassword = !showPassword"
                      >
                        <i
                          :class="showPassword ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye'"
                        ></i>
                      </button>
                    </div>
                  </div>

                  <!-- Password strength -->
                  <div v-if="form.password" class="password-strength">
                    <div class="strength-bars">
                      <span
                        v-for="n in 4"
                        :key="n"
                        :style="{
                          backgroundColor: n <= passwordStrength ? strengthColor : '#e9eeeb'
                        }"
                      ></span>
                    </div>

                    <div class="strength-caption">
                      Password strength

                      <strong :style="{ color: strengthColor }">
                        {{ strengthLabel }}
                      </strong>
                    </div>
                  </div>

                  <div class="password-rules">
                    <div
                      v-for="(rule, index) in passwordRules"
                      :key="rule.label"
                      :class="{ passed: rule.passed }"
                    >
                      <i
                        :class="rule.passed ? 'fa-solid fa-circle-check' : 'fa-regular fa-circle'"
                      ></i>

                      {{ rule.label }}

                      <span v-if="index > 0 && !rule.passed" class="optional"> (recommended) </span>
                    </div>
                  </div>

                  <div class="field-group">
                    <label for="confirm-password"> Confirm password </label>

                    <div class="input-wrapper">
                      <i class="fa-solid fa-shield-halved"></i>

                      <input
                        id="confirm-password"
                        v-model="form.confirm_password"
                        :type="showConfirmPassword ? 'text' : 'password'"
                        placeholder="Repeat your password"
                        autocomplete="new-password"
                        :disabled="registered"
                        required
                      />

                      <button
                        type="button"
                        class="password-toggle"
                        :aria-label="
                          showConfirmPassword
                            ? 'Hide confirmation password'
                            : 'Show confirmation password'
                        "
                        @click="showConfirmPassword = !showConfirmPassword"
                      >
                        <i
                          :class="
                            showConfirmPassword ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye'
                          "
                        ></i>
                      </button>
                    </div>

                    <small
                      v-if="form.confirm_password && form.password !== form.confirm_password"
                      class="validation-error"
                    >
                      Passwords do not match.
                    </small>
                  </div>

                  <label class="terms-checkbox">
                    <input v-model="form.accepted_terms" type="checkbox" :disabled="registered" />

                    <span>
                      I agree to Chopinz's

                      <router-link to="/terms" target="_blank"> Terms of Use </router-link>

                      and

                      <router-link to="/privacy" target="_blank"> Privacy Policy </router-link>.
                    </span>
                  </label>
                </div>
              </div>
            </Transition>

            <!-- API feedback -->
            <v-alert
              v-if="errorMessage"
              type="error"
              variant="tonal"
              density="compact"
              rounded="lg"
              class="mt-5"
              role="alert"
            >
              {{ errorMessage }}
            </v-alert>

            <v-alert
              v-if="successMessage"
              type="success"
              variant="tonal"
              density="compact"
              rounded="lg"
              class="mt-5"
            >
              {{ successMessage }}
            </v-alert>

            <!-- Continue button -->
            <button
              v-if="!registered"
              type="submit"
              class="continue-button"
              :disabled="!canContinue"
              :aria-busy="loading"
            >
              <template v-if="loading">
                <v-progress-circular indeterminate :size="19" :width="2" color="white" />

                Creating your account...
              </template>

              <template v-else>
                {{ currentStep === totalSteps ? 'Create account' : 'Continue' }}

                <i class="fa-solid fa-arrow-right"></i>
              </template>
            </button>

            <router-link v-else-if="!loading" :to="loginRoute" class="continue-button">
              Continue to sign in
              <i class="fa-solid fa-arrow-right"></i>
            </router-link>

            <!-- Terms -->
            <p v-if="currentStep < totalSteps" class="legal-copy">
              By continuing, you agree to our

              <router-link to="/terms" target="_blank"> Terms of Use </router-link>

              and

              <router-link to="/privacy" target="_blank"> Privacy Policy </router-link>.
            </p>
          </form>

          <!-- Login link -->
          <div class="login-prompt">
            Already have an account?

            <router-link :to="loginRoute" class="font-semibold text-[#00532D] hover:underline">
              Sign in
            </router-link>
          </div>
        </div>
      </div>

      <!-- Bottom support -->
      <footer class="registration-footer">
        <span>
          <i class="fa-solid fa-shield-halved"></i>
          Secure registration
        </span>

        <router-link to="/help">
          <i class="fa-regular fa-circle-question"></i>
          Need help?
        </router-link>
      </footer>
    </main>
  </div>
</template>

<style scoped>
.register-layout {
  --brand: #00532d;
  --brand-bright: #00b52d;
  --brand-light: #eaf8ef;
  --text: #14251c;
  --muted: #748078;

  display: grid;
  grid-template-columns: minmax(320px, 32%) minmax(0, 1fr);
  gap: 16px;
  min-height: 100dvh;
  padding: 12px;
  background: #f4f6f4;
  color: var(--text);
  font-family: 'Inter', sans-serif;
}

/* Promotional panel */

.promo-panel {
  position: sticky;
  top: 12px;
  height: calc(100dvh - 24px);
  min-height: 580px;
  overflow: hidden;
  isolation: isolate;
  border-radius: 22px;
  background: #003c21;
}

.promo-image {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
  z-index: -3;
}

.promo-overlay {
  position: absolute;
  inset: 0;
  z-index: -2;
  background: linear-gradient(
    180deg,
    rgba(0, 36, 20, 0.25) 0%,
    rgba(0, 32, 17, 0.05) 30%,
    rgba(0, 35, 20, 0.35) 52%,
    rgba(0, 30, 17, 0.95) 88%,
    #002e19 100%
  );
}

/* Logo notch inspired by reference */

.brand-cutout {
  position: absolute;
  top: 0;
  left: 0;
  width: 205px;
  height: 100px;
  background: #f4f6f4;
  clip-path: polygon(0 0, 100% 0, 72% 100%, 0 100%);
  border-bottom-right-radius: 26px;
  display: flex;
  align-items: flex-start;
  padding: 22px 20px;
}

.brand-logo {
  width: 130px;
  height: auto;
  object-fit: contain;
}

.slide-progress {
  position: absolute;
  top: 42px;
  right: 25px;
  left: 205px;
  display: flex;
  gap: 6px;
}

.slide-track {
  position: relative;
  flex: 1;
  height: 18px;
  padding: 7px 0;
  cursor: pointer;
  background: transparent;
  border: 0;
}

.slide-track span {
  display: block;
  height: 3px;
  width: 100%;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.35);
  transition: background 0.4s ease;
}

.slide-track span.active {
  background: white;
}

.promo-content {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 36px;
  color: white;
}

.promo-label {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 18px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 2px;
  color: #a7f3c0;
}

.promo-label span {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #00d746;
  box-shadow: 0 0 12px #00b52d;
}

.promo-content h1 {
  max-width: 440px;
  font-size: clamp(30px, 3.1vw, 48px);
  font-weight: 800;
  line-height: 1.12;
  letter-spacing: -1.8px;
}

.promo-content p {
  max-width: 360px;
  margin-top: 20px;
  color: rgba(255, 255, 255, 0.78);
  font-size: 14px;
  line-height: 1.8;
}

.promo-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-top: 38px;
  padding-top: 22px;
  border-top: 1px solid rgba(255, 255, 255, 0.15);
  color: rgba(255, 255, 255, 0.65);
  font-size: 10px;
}

.promo-footer a {
  color: inherit;
  text-decoration: none;
}

.promo-footer a:hover {
  color: white;
}

/* Registration panel */

.registration-panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: calc(100dvh - 24px);
  background: white;
  border-radius: 22px;
  overflow: hidden;
}

.registration-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  min-height: 82px;
  padding: 18px 26px;
  border-bottom: 1px solid #f0f2f0;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 13px;
  flex-shrink: 0;
}

.back-button {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  font-size: 17px;
  color: #28352d;
  cursor: pointer;
  transition: all 0.2s ease;
}

.back-button:hover {
  background: var(--brand-light);
  color: var(--brand);
}

.back-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.header-title {
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
}

.desktop-step {
  color: #7b877e;
  font-size: 13px;
  font-weight: 500;
}

.step-progress {
  display: flex;
  align-items: center;
  gap: 5px;
  width: 250px;
  max-width: 30%;
}

.step-track {
  flex: 1;
  height: 4px;
  overflow: hidden;
  border-radius: 10px;
  background: #edf1ee;
}

.step-track span {
  display: block;
  width: 0;
  height: 100%;
  border-radius: inherit;
  background: var(--brand-bright);
  transition: width 0.4s ease;
}

.step-track span.completed {
  width: 100%;
}

.step-track span.current {
  width: 45%;
}

.header-language {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 12px 15px;
  border-radius: 12px;
  background: #f5f7f5;
  color: #536057;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
}

/* Form positioning */

.registration-body {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 45px 28px;
}

.form-container {
  width: 100%;
  max-width: 430px;
  margin: auto;
}

.mobile-brand {
  display: none;
}

.step-heading {
  margin-bottom: 28px;
}

.step-eyebrow {
  margin-bottom: 12px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.8px;
  color: var(--brand);
}

.step-heading h2 {
  margin: 0;
  color: var(--text);
  font-size: 29px;
  font-weight: 800;
  line-height: 1.25;
  letter-spacing: -1px;
}

.step-heading p {
  margin-top: 8px;
  color: #78827b;
  font-size: 13px;
  line-height: 1.7;
}

/* Account selection */

.account-options {
  display: flex;
  flex-direction: column;
  gap: 13px;
}

.account-option {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 18px 15px;
  border: 1.5px solid #e5eae6;
  border-radius: 16px;
  background: white;
  text-align: left;
  cursor: pointer;
  transition: all 0.25s ease;
}

.account-option:hover {
  border-color: #81b999;
  transform: translateY(-2px);
}

.account-option.selected {
  border-color: var(--brand);
  background: #f3faf5;
  box-shadow: 0 0 0 1px var(--brand);
}

.account-icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 48px;
  height: 48px;
  border-radius: 13px;
  background: var(--brand-light);
  color: var(--brand);
  font-size: 19px;
}

.account-option.selected .account-icon {
  background: var(--brand);
  color: white;
}

.account-copy {
  flex: 1;
  min-width: 0;
}

.account-copy h3 {
  color: var(--text);
  font-size: 14px;
  font-weight: 700;
}

.account-copy p {
  margin-top: 4px;
  color: #79847d;
  font-size: 11px;
  line-height: 1.6;
}

.account-radio {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  border: 1.5px solid #d5ddd7;
  border-radius: 50%;
  font-size: 9px;
  color: white;
}

.account-option.selected .account-radio {
  border-color: var(--brand);
  background: var(--brand);
}

.information-note {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 10px;
  background: #f4f8f5;
  color: #6c7e71;
  font-size: 11px;
  line-height: 1.7;
}

.information-note i {
  margin-top: 3px;
  color: var(--brand);
}

/* Input fields */

.fields {
  display: flex;
  flex-direction: column;
  gap: 19px;
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.field-group label {
  color: #26382d;
  font-size: 13px;
  font-weight: 600;
}

.input-wrapper {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 53px;
  padding: 0 15px;
  border: 1px solid #dfe5e0;
  border-radius: 11px;
  background: #fff;
  transition: all 0.2s ease;
}

.input-wrapper:focus-within {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px rgba(0, 83, 45, 0.08);
}

.input-wrapper > i {
  color: #94a098;
  font-size: 14px;
}

.input-wrapper:focus-within > i {
  color: var(--brand);
}

.input-wrapper input {
  flex: 1;
  width: 100%;
  min-width: 0;
  padding: 15px 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--text);
  font-size: 14px;
}

.input-wrapper input::placeholder {
  color: #a0aaa3;
  font-size: 13px;
}

.field-group small {
  font-size: 11px;
  line-height: 1.5;
  color: #89948c;
}

.optional {
  color: #9ba59e;
  font-size: 10px;
  font-weight: 400;
}

.field-group .validation-error {
  color: #dc2626;
}

.password-toggle {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 25px;
  height: 30px;
  border: 0;
  background: transparent;
  color: #89958c;
  cursor: pointer;
}

.password-toggle:hover {
  color: var(--brand);
}

/* Password strength */

.password-strength {
  margin-top: -5px;
}

.strength-bars {
  display: flex;
  gap: 5px;
}

.strength-bars span {
  flex: 1;
  height: 4px;
  border-radius: 10px;
  transition: background-color 0.3s ease;
}

.strength-caption {
  display: flex;
  justify-content: space-between;
  margin-top: 7px;
  color: #859087;
  font-size: 10px;
}

.password-rules {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 9px;
}

.password-rules > div {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  color: #89948c;
  font-size: 10px;
}

.password-rules > div.passed {
  color: var(--brand);
}

.password-rules i {
  font-size: 11px;
}

.terms-checkbox {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  font-size: 12px;
  color: #6d7970;
  line-height: 1.7;
  cursor: pointer;
}

.terms-checkbox input {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  margin-top: 3px;
  accent-color: var(--brand);
}

.terms-checkbox a,
.legal-copy a {
  color: var(--brand);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
}

/* Continue button */

.continue-button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  width: 100%;
  min-height: 52px;
  margin-top: 25px;
  padding: 14px 18px;
  border: 0;
  border-radius: 11px;
  background: var(--brand);
  color: white;
  font-size: 14px;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
  transition: all 0.25s ease;
}

.continue-button:not(:disabled):hover {
  background: #006d3c;
  box-shadow: 0 8px 22px rgba(0, 83, 45, 0.18);
  transform: translateY(-1px);
}

.continue-button:not(:disabled):active {
  transform: translateY(0);
}

.continue-button:disabled {
  background: #eef1ef;
  color: #9aa69e;
  cursor: not-allowed;
  box-shadow: none;
}

.continue-button i {
  font-size: 12px;
}

.continue-button:disabled[aria-busy='true'] {
  background: var(--brand);
  color: white;
  opacity: 0.85;
}

.legal-copy {
  max-width: 340px;
  margin: 22px auto 0;
  color: #78837b;
  font-size: 12px;
  line-height: 1.7;
  text-align: center;
}

.login-prompt {
  margin-top: 38px;
  color: #89948c;
  font-size: 13px;
  text-align: center;
}

.login-prompt a {
  margin-left: 4px;
  color: var(--brand);
  font-weight: 700;
  text-decoration: none;
}

.login-prompt a:hover {
  text-decoration: underline;
}

.registration-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 20px 28px;
  color: #99a39b;
  font-size: 11px;
}

.registration-footer i {
  margin-right: 5px;
  color: var(--brand);
}

.registration-footer a {
  color: #78847b;
  text-decoration: none;
}

/* Keyboard accessibility */

button:focus-visible,
a:focus-visible,
input[type='checkbox']:focus-visible {
  outline: 2px solid var(--brand-bright);
  outline-offset: 4px;
}

/* Step transitions */

.step-forward-enter-active,
.step-forward-leave-active,
.step-backward-enter-active,
.step-backward-leave-active {
  transition:
    opacity 0.22s ease,
    transform 0.22s ease;
}

.step-forward-enter-from {
  opacity: 0;
  transform: translateX(18px);
}

.step-forward-leave-to {
  opacity: 0;
  transform: translateX(-18px);
}

.step-backward-enter-from {
  opacity: 0;
  transform: translateX(-18px);
}

.step-backward-leave-to {
  opacity: 0;
  transform: translateX(18px);
}

.image-fade-enter-active,
.image-fade-leave-active {
  transition: opacity 0.6s ease;
}

.image-fade-enter-from,
.image-fade-leave-to {
  opacity: 0;
}

.promo-text-enter-active,
.promo-text-leave-active {
  transition: all 0.35s ease;
}

.promo-text-enter-from {
  opacity: 0;
  transform: translateY(15px);
}

.promo-text-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}

/* Tablet */

@media (max-width: 1150px) {
  .register-layout {
    grid-template-columns: 32% minmax(0, 1fr);
  }

  .header-language {
    display: none;
  }

  .step-progress {
    max-width: 42%;
  }

  .promo-content {
    padding: 25px;
  }

  .brand-cutout {
    width: 170px;
    height: 85px;
    padding: 20px 15px;
  }

  .brand-logo {
    width: 105px;
  }

  .slide-progress {
    left: 170px;
    right: 18px;
    top: 30px;
  }
}

/* Mobile */

@media (max-width: 767px) {
  .register-layout {
    display: block;
    padding: 0;
    min-height: 100dvh;
    background: white;
  }

  .promo-panel {
    display: none;
  }

  .registration-panel {
    min-height: 100dvh;
    border-radius: 0;
  }

  .registration-header {
    min-height: 66px;
    padding: 14px 18px;
    gap: 14px;
  }

  .header-left {
    gap: 8px;
  }

  .back-button {
    width: 25px;
    height: 32px;
    font-size: 16px;
  }

  .header-title {
    font-size: 13px;
  }

  .desktop-step {
    display: none;
  }

  .step-progress {
    flex: 1;
    max-width: 100%;
    width: auto;
    gap: 4px;
  }

  .registration-body {
    padding: 36px 22px;
  }

  .form-container {
    max-width: 430px;
  }

  .mobile-brand {
    display: block;
    width: fit-content;
    margin-bottom: 25px;
  }

  .mobile-brand img {
    width: 115px;
    height: auto;
  }

  .step-heading {
    margin-bottom: 23px;
  }

  .step-heading h2 {
    font-size: 25px;
    letter-spacing: -0.8px;
  }

  .step-heading p {
    font-size: 12px;
  }

  .account-option {
    padding: 15px 12px;
    gap: 11px;
  }

  .account-icon {
    width: 43px;
    height: 43px;
    font-size: 17px;
  }

  .account-copy h3 {
    font-size: 13px;
  }

  .account-copy p {
    font-size: 11px;
  }

  .input-wrapper {
    min-height: 51px;
  }

  .input-wrapper input {
    font-size: 16px;
  }

  .continue-button {
    min-height: 50px;
  }

  .registration-footer {
    padding: 18px 22px;
    padding-bottom: max(18px, env(safe-area-inset-bottom));
    font-size: 10px;
  }
}

@media (max-width: 360px) {
  .registration-body {
    padding: 28px 16px;
  }

  .step-heading h2 {
    font-size: 23px;
  }

  .password-rules {
    grid-template-columns: 1fr;
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
}
</style>
