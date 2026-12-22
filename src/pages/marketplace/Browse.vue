
<script setup lang="ts">
import {
  ref,
  computed,
  watch,
  nextTick,
  onBeforeUnmount
} from 'vue'

import { useRoute, useRouter } from 'vue-router'

import gsap from 'gsap'
import AOS from 'aos'

import {
  get,
  errorText
} from '@/services/marketplace'

import ProductCard from '@/components/marketplace/ProductCard.vue'
import StoreCard from '@/components/marketplace/StoreCard.vue'

/* ==========================================
   STATE
========================================== */

const route = useRoute()
const router = useRouter()

const root = ref<HTMLElement | null>(null)
const heroRef = ref<HTMLElement | null>(null)
const resultsRef = ref<HTMLElement | null>(null)
const searchInput = ref<HTMLInputElement | null>(null)

const data = ref<any>({})
const loading = ref(true)
const error = ref('')
const search = ref(String(route.query.search || ''))

const LIMIT = 24

let heroContext: gsap.Context | undefined
let resultsContext: gsap.Context | undefined

let requestVersion = 0
let disposed = false

/* ==========================================
   ROUTE STATE
========================================== */

const kind = computed(() =>
  String(route.meta.kind || 'products')
)

const page = computed(() => {
  const value = Number(route.query.page || 1)

  return Number.isFinite(value)
    ? Math.max(1, Math.floor(value))
    : 1
})

const city = computed(() =>
  String(route.query.city || '')
)

const categoryId = computed(() =>
  String(route.query.category_id || '')
)

const currentSearch = computed(() =>
  String(route.query.search || '')
)

/* ==========================================
   PAGE CONFIGURATION
========================================== */

const pageConfig = computed(() => {
  switch (kind.value) {
    case 'stores':
      return {
        eyebrow: 'THE MARKETPLACE',
        title: 'Explore stores.',
        description: 'Discover your next favourite.',
        icon: 'fa-store',
        placeholder: 'Find your favourite store',
        section: 'Discover stores',
        unit: 'stores'
      }

    case 'categories':
      return {
        eyebrow: 'FIND YOUR FAVOURITES',
        title: 'Shop by category.',
        description: 'Something for every moment.',
        icon: 'fa-layer-group',
        placeholder: '',
        section: 'Explore categories',
        unit: 'categories'
      }

    case 'search':
      return {
        eyebrow: 'DISCOVER SOMETHING NEW',
        title: 'Search results.',
        description: currentSearch.value
          ? `Showing results for "${currentSearch.value}"`
          : 'Find exactly what you need.',
        icon: 'fa-magnifying-glass',
        placeholder: 'Search stores and products',
        section: 'Search results',
        unit: 'results'
      }

    default:
      return {
        eyebrow: 'SHOP YOUR WAY',
        title: 'Explore products.',
        description: 'Everyday essentials and more.',
        icon: 'fa-bag-shopping',
        placeholder: 'Find something you love',
        section: 'Discover products',
        unit: 'products'
      }
  }
})

/* ==========================================
   COMPUTED RESULTS
========================================== */

const stores = computed<any[]>(() => {
  if (kind.value === 'search') {
    return data.value.stores?.items || []
  }

  if (kind.value === 'stores') {
    return data.value.items || []
  }

  return []
})

const products = computed<any[]>(() => {
  if (kind.value === 'search') {
    return data.value.products?.items || []
  }

  if (kind.value === 'products') {
    return data.value.items || []
  }

  return []
})

const businessCategories = computed<any[]>(
  () => data.value.business_categories || []
)

const productCategories = computed<any[]>(
  () => data.value.product_categories || []
)

const total = computed(() => {
  if (kind.value === 'categories') {
    return (
      businessCategories.value.length +
      productCategories.value.length
    )
  }

  if (kind.value === 'search') {
    return (
      Number(data.value.stores?.total || 0) +
      Number(data.value.products?.total || 0)
    )
  }

  return Number(data.value.total || 0)
})

const visibleCount = computed(() => {
  if (kind.value === 'categories') {
    return (
      businessCategories.value.length +
      productCategories.value.length
    )
  }

  return stores.value.length + products.value.length
})

const totalPages = computed(() => {
  const count =
    kind.value === 'search'
      ? Math.max(
          Number(data.value.stores?.total || 0),
          Number(data.value.products?.total || 0)
        )
      : Number(data.value.total || 0)

  return Math.max(1, Math.ceil(count / LIMIT))
})

const hasResults = computed(
  () => visibleCount.value > 0
)

const hasFilters = computed(() =>
  Boolean(
    currentSearch.value ||
    city.value ||
    categoryId.value ||
    route.params.slug
  )
)

/* ==========================================
   CATEGORY DESIGN
========================================== */

const categoryThemes = [
  {
    match: /food|restaurant|cafe|meal/i,
    icon: 'fa-utensils',
    background: '#f9ebd9',
    color: '#a76520'
  },
  {
    match: /grocery|vegetable|fruit|fresh/i,
    icon: 'fa-carrot',
    background: '#e5f2df',
    color: '#397b37'
  },
  {
    match: /fashion|clothing|wear/i,
    icon: 'fa-shirt',
    background: '#eee7f7',
    color: '#8057a9'
  },
  {
    match: /electronics|phone|computer/i,
    icon: 'fa-mobile-screen-button',
    background: '#e4edf9',
    color: '#426da9'
  },
  {
    match: /beauty|cosmetic|health/i,
    icon: 'fa-spa',
    background: '#f8e5ed',
    color: '#b75e86'
  },
  {
    match: /drink|beverage|juice/i,
    icon: 'fa-mug-hot',
    background: '#f4eadf',
    color: '#93683c'
  },
  {
    match: /wholesale|bulk/i,
    icon: 'fa-boxes-stacked',
    background: '#e6ece8',
    color: '#426b52'
  },
  {
    match: /retail|shopping/i,
    icon: 'fa-bag-shopping',
    background: '#e1f1e7',
    color: '#00532d'
  },
  {
    match: /home|furniture/i,
    icon: 'fa-couch',
    background: '#f4ebdf',
    color: '#96703d'
  }
]

function categoryTheme(
  name: string,
  type: 'business' | 'product'
) {
  return (
    categoryThemes.find((theme) =>
      theme.match.test(name || '')
    ) || {
      icon:
        type === 'business'
          ? 'fa-store'
          : 'fa-box-open',
      background: '#e6f1e9',
      color: '#00532d'
    }
  )
}

/* ==========================================
   GSAP ANIMATIONS
========================================== */

function reducedMotion() {
  return window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches
}

function animateHero() {
  if (
    disposed ||
    !heroRef.value ||
    reducedMotion()
  ) return

  heroContext?.revert()

  heroContext = gsap.context(() => {
    const timeline = gsap.timeline({
      defaults: {
        ease: 'power3.out'
      }
    })

    timeline.from('.bm-hero-copy > *', {
      opacity: 0,
      y: 18,
      duration: 0.55,
      stagger: 0.09,
      clearProps: 'opacity,transform'
    })

    .from(
      '.bm-hero-art',
      {
        opacity: 0,
        scale: 0.65,
        rotation: -15,
        duration: 0.85,
        ease: 'back.out(1.5)',
        clearProps: 'opacity,transform'
      },
      '-=0.5'
    )

    gsap.to('.bm-hero-float', {
      y: -7,
      rotation: 4,
      duration: 3,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut'
    })

    gsap.to('.bm-orbit', {
      rotation: 360,
      duration: 45,
      repeat: -1,
      ease: 'none'
    })
  }, heroRef.value)
}

function animateResults() {
  if (
    disposed ||
    !resultsRef.value ||
    reducedMotion()
  ) return

  resultsContext?.revert()

  resultsContext = gsap.context(() => {
    gsap.from('.bm-section-heading', {
      opacity: 0,
      y: 12,
      duration: 0.45,
      stagger: 0.08,
      ease: 'power3.out',
      clearProps: 'opacity,transform'
    })

    const cards = gsap.utils.toArray<HTMLElement>(
      '.bm-result-card'
    )

    gsap.from(cards, {
      opacity: 0,
      y: 25,
      scale: 0.96,
      duration: 0.55,
      stagger: {
        amount: 0.65
      },
      ease: 'back.out(1.15)',
      clearProps: 'opacity,transform'
    })

    gsap.from('.bm-pagination', {
      opacity: 0,
      y: 12,
      duration: 0.4,
      delay: 0.2,
      clearProps: 'opacity,transform'
    })
  }, resultsRef.value)
}

function animatePress(event: PointerEvent) {
  if (reducedMotion()) return

  const target = event.currentTarget as HTMLElement

  gsap.fromTo(
    target,
    { scale: 0.95 },
    {
      scale: 1,
      duration: 0.45,
      ease: 'back.out(2)',
      overwrite: 'auto',
      clearProps: 'transform'
    }
  )
}

/* ==========================================
   API LOADING
========================================== */

async function load() {
  const version = ++requestVersion

  loading.value = true
  error.value = ''

  resultsContext?.revert()

  try {
    const params = {
      page: page.value,
      limit: LIMIT,
      search: currentSearch.value || undefined,
      category_id: categoryId.value || undefined,
      city: city.value || undefined
    }

    const currentKind = kind.value
    const slug = route.params.slug

    if (slug) {
      const cats = await get(
        'marketplace-categories'
      )

      if (
        disposed ||
        version !== requestVersion
      ) return

      const category =
        cats.product_categories?.find(
          (item: any) => item.slug === slug
        )

      if (!category) {
        throw new Error('Category not found')
      }

      params.category_id = category.id
    }

    const endpoint =
      currentKind === 'stores' && params.city
        ? 'nearby'
        : currentKind

    const result = await get(
      `marketplace-${endpoint}`,
      params
    )

    if (
      disposed ||
      version !== requestVersion
    ) return

    data.value = result || {}
  } catch (e) {
    if (
      disposed ||
      version !== requestVersion
    ) return

    error.value = errorText(e)
  } finally {
    if (
      !disposed &&
      version === requestVersion
    ) {
      loading.value = false

      await nextTick()

      if (
        !disposed &&
        version === requestVersion
      ) {
        animateResults()
        AOS.refreshHard()
      }
    }
  }
}

/* ==========================================
   SEARCH AND PAGINATION
========================================== */

function go(nextPage: number) {
  const query = {
    ...route.query,
    page: Math.max(1, nextPage),
    search: search.value.trim() || undefined
  }

  const destination = router.resolve({
    query
  })

  if (destination.fullPath === route.fullPath) {
    return
  }

  void router.push({ query })
}

function submitSearch() {
  go(1)

  searchInput.value?.blur()
}

function clearSearch() {
  search.value = ''

  go(1)
}

function clearFilters() {
  search.value = ''

  if (route.params.slug) {
    void router.push({
      name: 'marketplace-products'
    })

    return
  }

  const query = {
    ...route.query
  }

  delete query.search
  delete query.category_id
  delete query.city
  delete query.page

  void router.push({ query })
}

function changePage(nextPage: number) {
  if (
    loading.value ||
    nextPage < 1 ||
    nextPage > totalPages.value
  ) return

  go(nextPage)
}

/* ==========================================
   REACTIVE ROUTE LOADING

   One watcher handles initial loading,
   searching, filtering and pagination.
========================================== */

watch(
  () => route.fullPath,
  async () => {
    search.value = currentSearch.value

    const pending = load()

    await nextTick()

    if (!disposed) {
      animateHero()
    }

    await pending
  },
  {
    immediate: true
  }
)

/* ==========================================
   CLEANUP
========================================== */

onBeforeUnmount(() => {
  disposed = true
  requestVersion++

  heroContext?.revert()
  resultsContext?.revert()

  if (root.value) {
    gsap.killTweensOf(
      root.value.querySelectorAll(
        '.bm-pressable'
      )
    )
  }
})
</script>

<template>
  <section
    ref="root"
    class="bm-page"
  >

    <!-- =====================================
         ANIMATED HERO
    ====================================== -->

    <div
      ref="heroRef"
      class="bm-hero"
    >

      <div class="bm-hero-glow" />

      <div class="bm-orbit">
        <span />
        <span />
      </div>

      <div class="bm-hero-copy">

        <span class="bm-eyebrow">
          <span class="bm-live-dot" />
          {{ pageConfig.eyebrow }}
        </span>

        <h1>
          {{ pageConfig.title }}
        </h1>

        <p>
          {{ pageConfig.description }}
        </p>

        <div
          v-if="!loading && !error"
          class="bm-hero-count"
        >
          <i class="fa-solid fa-layer-group" />

          {{ total }} {{ pageConfig.unit }}
          available
        </div>

        <div
          v-else-if="loading"
          class="bm-hero-count"
        >
          <i class="fa-solid fa-spinner fa-spin" />

          Discovering...
        </div>

      </div>

      <div
        class="bm-hero-art"
        aria-hidden="true"
      >

        <div class="bm-hero-float">

          <div class="bm-art-circle">

            <i
              :class="[
                'fa-solid',
                pageConfig.icon
              ]"
            />

          </div>

          <div class="bm-art-sparkle">
            <i class="fa-solid fa-sparkles" />
          </div>

          <div class="bm-art-mini">
            <i class="fa-solid fa-arrow-up-right-from-square" />
          </div>

        </div>

      </div>

    </div>

    <!-- =====================================
         SEARCH
    ====================================== -->

    <form
      v-if="kind !== 'categories'"
      class="bm-search"
      role="search"
      @submit.prevent="submitSearch"
    >

      <span class="bm-search-icon">
        <i class="fa-solid fa-magnifying-glass" />
      </span>

      <input
        ref="searchInput"
        v-model="search"
        type="search"
        enterkeyhint="search"
        autocomplete="off"
        aria-label="Search marketplace"
        :placeholder="pageConfig.placeholder"
      />

      <button
        v-if="search"
        type="button"
        class="bm-search-clear"
        aria-label="Clear search"
        @click="clearSearch"
      >
        <i class="fa-solid fa-xmark" />
      </button>

      <button
        type="submit"
        class="bm-search-submit bm-pressable"
        aria-label="Submit search"
        @pointerdown="animatePress"
      >
        <i class="fa-solid fa-arrow-right" />
      </button>

    </form>

    <!-- =====================================
         ACTIVE FILTERS
    ====================================== -->

    <div
      v-if="hasFilters"
      class="bm-filters"
    >

      <span
        v-if="city"
        class="bm-filter-chip"
      >
        <i class="fa-solid fa-location-dot" />
        {{ city }}
      </span>

      <span
        v-if="currentSearch"
        class="bm-filter-chip"
      >
        <i class="fa-solid fa-magnifying-glass" />
        {{ currentSearch }}
      </span>

      <span
        v-if="categoryId || route.params.slug"
        class="bm-filter-chip"
      >
        <i class="fa-solid fa-layer-group" />
        Category
      </span>

      <button
        class="bm-clear-filters"
        @click="clearFilters"
      >
        Clear filters
      </button>

    </div>

    <!-- =====================================
         ERROR STATE
    ====================================== -->

    <div
      v-if="error"
      class="bm-state bm-error"
      role="alert"
    >

      <div class="bm-state-icon">
        <i class="fa-solid fa-triangle-exclamation" />
      </div>

      <h3>Something went wrong.</h3>

      <p>{{ error }}</p>

      <button
        class="bm-primary bm-pressable"
        @click="load"
        @pointerdown="animatePress"
      >
        <i class="fa-solid fa-rotate-right" />
        Try again
      </button>

    </div>

    <!-- =====================================
         SKELETON LOADING
    ====================================== -->

    <div
      v-else-if="loading"
      class="bm-loading"
      aria-label="Loading marketplace"
      aria-busy="true"
    >

      <div class="bm-loading-heading" />

      <div
        class="bm-skeleton-grid"
        :class="{
          'bm-skeleton-stores': kind === 'stores'
        }"
      >

        <div
          v-for="i in 6"
          :key="i"
          class="bm-skeleton-card"
        >

          <div class="bm-skeleton-image" />

          <div class="bm-skeleton-body">
            <span />
            <span />
            <span />
          </div>

        </div>

      </div>

    </div>

    <!-- =====================================
         RESULTS
    ====================================== -->

    <div
      v-else
      ref="resultsRef"
      class="bm-results"
    >

      <!-- CATEGORY BROWSING -->

      <template v-if="kind === 'categories'">

        <section
          v-if="businessCategories.length"
          class="bm-section"
        >

          <div class="bm-section-heading">

            <div>
              <span class="bm-section-kicker">
                EXPLORE
              </span>

              <h2>Business categories</h2>
            </div>

            <span class="bm-result-count">
              {{ businessCategories.length }}
            </span>

          </div>

          <div class="bm-category-grid">

            <router-link
              v-for="category in businessCategories"
              :key="category.id"
              :to="{
                name: 'marketplace-stores',
                query: {
                  category_id: category.id
                }
              }"
              class="bm-category-card bm-result-card bm-pressable"
              @pointerdown="animatePress"
            >

              <div
                class="bm-category-icon"
                :style="{
                  background: categoryTheme(
                    category.name,
                    'business'
                  ).background,
                  color: categoryTheme(
                    category.name,
                    'business'
                  ).color
                }"
              >

                <i
                  :class="[
                    'fa-solid',
                    categoryTheme(
                      category.name,
                      'business'
                    ).icon
                  ]"
                />

              </div>

              <strong>
                {{ category.name }}
              </strong>

              <span class="bm-category-link">
                Explore stores
                <i class="fa-solid fa-arrow-right" />
              </span>

            </router-link>

          </div>

        </section>

        <section
          v-if="productCategories.length"
          class="bm-section"
        >

          <div class="bm-section-heading">

            <div>
              <span class="bm-section-kicker">
                SHOP YOUR WAY
              </span>

              <h2>Product categories</h2>
            </div>

            <span class="bm-result-count">
              {{ productCategories.length }}
            </span>

          </div>

          <div class="bm-category-grid">

            <router-link
              v-for="category in productCategories"
              :key="category.id"
              :to="{
                name: 'marketplace-products',
                query: {
                  category_id: category.id
                }
              }"
              class="bm-category-card bm-result-card bm-pressable"
              @pointerdown="animatePress"
            >

              <div
                class="bm-category-icon"
                :style="{
                  background: categoryTheme(
                    category.name,
                    'product'
                  ).background,
                  color: categoryTheme(
                    category.name,
                    'product'
                  ).color
                }"
              >

                <i
                  :class="[
                    'fa-solid',
                    categoryTheme(
                      category.name,
                      'product'
                    ).icon
                  ]"
                />

              </div>

              <strong>
                {{ category.name }}
              </strong>

              <span class="bm-category-link">
                Shop now
                <i class="fa-solid fa-arrow-right" />
              </span>

            </router-link>

          </div>

        </section>

      </template>

      <!-- STORES AND PRODUCTS -->

      <template v-else>

        <!-- Store results -->

        <section
          v-if="stores.length"
          class="bm-section"
        >

          <div class="bm-section-heading">

            <div>

              <span class="bm-section-kicker">
                DISCOVER LOCAL
              </span>

              <h2>
                {{
                  kind === 'search'
                    ? 'Matching stores'
                    : 'Discover stores'
                }}
              </h2>

            </div>

            <span class="bm-result-count">
              {{ stores.length }} results
            </span>

          </div>

          <div class="mp-store-grid bm-store-grid">

            <div
              v-for="store in stores"
              :key="store.id"
              class="bm-result-card bm-store-item"
            >

              <StoreCard :store="store" />

            </div>

          </div>

        </section>

        <!-- Product results -->

        <section
          v-if="products.length"
          class="bm-section"
        >

          <div class="bm-section-heading">

            <div>

              <span class="bm-section-kicker">
                FIND YOUR FAVOURITES
              </span>

              <h2>
                {{
                  kind === 'search'
                    ? 'Matching products'
                    : 'Discover products'
                }}
              </h2>

            </div>

            <span class="bm-result-count">
              {{ products.length }} results
            </span>

          </div>

          <div class="mp-grid bm-product-grid">

            <div
              v-for="product in products"
              :key="product.id"
              class="bm-result-card bm-product-item"
            >

              <ProductCard :product="product" />

            </div>

          </div>

        </section>

      </template>

      <!-- ===================================
           EMPTY STATE
      ==================================== -->

      <div
        v-if="!hasResults"
        class="bm-state bm-empty"
      >

        <div class="bm-state-icon">
          <i class="fa-solid fa-basket-shopping" />
        </div>

        <h3>Nothing found just yet.</h3>

        <p>
          Try a different search or explore more
          of the marketplace.
        </p>

        <button
          v-if="hasFilters"
          class="bm-primary bm-pressable"
          @click="clearFilters"
          @pointerdown="animatePress"
        >
          Clear filters
          <i class="fa-solid fa-arrow-right" />
        </button>

        <router-link
          v-else
          to="/"
          class="bm-primary"
        >
          Back to marketplace
          <i class="fa-solid fa-arrow-right" />
        </router-link>

      </div>

      <!-- ===================================
           PAGINATION
      ==================================== -->

      <div
        v-if="
          kind !== 'categories' &&
          totalPages > 1
        "
        class="bm-pagination"
      >

        <button
          class="bm-page-button bm-pressable"
          :disabled="page <= 1"
          aria-label="Previous page"
          @click="changePage(page - 1)"
          @pointerdown="animatePress"
        >
          <i class="fa-solid fa-chevron-left" />
        </button>

        <div class="bm-page-info">

          <span>Page</span>

          <strong>
            {{ page }}
          </strong>

          <span>
            of {{ totalPages }}
          </span>

        </div>

        <button
          class="bm-page-button bm-pressable"
          :disabled="page >= totalPages"
          aria-label="Next page"
          @click="changePage(page + 1)"
          @pointerdown="animatePress"
        >
          <i class="fa-solid fa-chevron-right" />
        </button>

      </div>

      <!-- END OF RESULTS -->

      <div
        v-if="hasResults"
        class="bm-end-note"
      >
        <span />
        <i class="fa-solid fa-bag-shopping" />
        <span />
      </div>

    </div>

  </section>
</template>

<style scoped>
/* ==========================================
   DESIGN SYSTEM
========================================== */

.bm-page {
  --bm-green: #00532d;
  --bm-dark: #00351e;
  --bm-light: #00b52d;
  --bm-text: #192c21;
  --bm-muted: #75847b;
  --bm-border: #e5ece6;
  --bm-surface: #ffffff;

  display: flex;
  flex-direction: column;
  gap: 18px;

  width: 100%;
  min-width: 0;

  padding-bottom: 24px;
}

/* ==========================================
   PREMIUM HERO
========================================== */

.bm-hero {
  position: relative;
  isolation: isolate;

  display: flex;
  align-items: center;

  min-height: 164px;

  padding: 23px 20px;

  overflow: hidden;

  border-radius: 23px;

  background:
    radial-gradient(
      circle at 95% 10%,
      rgba(49, 181, 95, 0.24),
      transparent 60%
    ),
    linear-gradient(
      125deg,
      #00351e 0%,
      #00532d 48%,
      #087b45 100%
    );

  box-shadow:
    0 10px 25px rgba(0, 83, 45, 0.12);
}

.bm-hero-copy {
  position: relative;
  z-index: 2;

  width: 75%;
}

.bm-eyebrow {
  display: flex;
  align-items: center;
  gap: 7px;

  color: #b7e9c5;

  font-size: 9px;
  font-weight: 700;
  letter-spacing: 1.6px;
}

.bm-live-dot {
  width: 6px;
  height: 6px;

  border-radius: 50%;

  background: #a4edb5;

  box-shadow:
    0 0 0 4px rgba(164, 237, 181, 0.12);
}

.bm-hero h1 {
  margin: 12px 0 6px;

  color: #fff;

  font-size: clamp(23px, 5.5vw, 32px);
  font-weight: 800;
  line-height: 1.12;
  letter-spacing: -1.2px;
}

.bm-hero p {
  margin: 0;

  color: rgba(255, 255, 255, 0.8);

  font-size: 12px;
  line-height: 1.6;

  overflow-wrap: anywhere;
}

.bm-hero-count {
  display: inline-flex;
  align-items: center;
  gap: 7px;

  margin-top: 15px;
  padding: 7px 11px;

  border-radius: 20px;
  border: 1px solid rgba(255, 255, 255, 0.12);

  background: rgba(255, 255, 255, 0.1);

  color: #fff;

  font-size: 10px;
  font-weight: 500;
}

.bm-hero-count i {
  color: #b7e9c5;
  font-size: 10px;
}

/* ==========================================
   HERO DECORATIONS
========================================== */

.bm-hero-glow {
  position: absolute;
  z-index: -1;

  width: 230px;
  height: 230px;

  top: -140px;
  right: -60px;

  border-radius: 50%;

  background: rgba(255, 255, 255, 0.06);

  pointer-events: none;
}

.bm-orbit {
  position: absolute;
  z-index: -1;

  width: 210px;
  height: 210px;

  top: -20px;
  right: -80px;

  border: 1px dashed rgba(255, 255, 255, 0.13);
  border-radius: 50%;

  pointer-events: none;
}

.bm-orbit span {
  position: absolute;

  width: 7px;
  height: 7px;

  border-radius: 50%;

  background: rgba(255, 255, 255, 0.3);
}

.bm-orbit span:first-child {
  top: 20px;
  left: 36px;
}

.bm-orbit span:last-child {
  bottom: 20px;
  right: 36px;
}

.bm-hero-art {
  position: absolute;

  right: 15px;
  top: 50%;

  width: 88px;
  height: 88px;

  margin-top: -44px;

  pointer-events: none;
}

.bm-hero-float {
  position: relative;

  width: 100%;
  height: 100%;
}

.bm-art-circle {
  display: grid;
  place-items: center;

  width: 88px;
  height: 88px;

  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 27px;

  background: linear-gradient(
    145deg,
    rgba(255, 255, 255, 0.19),
    rgba(255, 255, 255, 0.06)
  );

  color: #d5f6de;

  font-size: 37px;

  transform: rotate(-8deg);

  box-shadow:
    0 10px 30px rgba(0, 30, 15, 0.12);
}

.bm-art-sparkle {
  position: absolute;

  top: -10px;
  right: -6px;

  color: #d5f6de;

  font-size: 18px;
}

.bm-art-mini {
  position: absolute;

  right: -5px;
  bottom: -7px;

  display: grid;
  place-items: center;

  width: 30px;
  height: 30px;

  border-radius: 10px;

  background: #e6f5e9;

  color: var(--bm-green);

  font-size: 12px;

  box-shadow:
    0 5px 12px rgba(0, 40, 20, 0.15);
}

/* ==========================================
   SEARCH
========================================== */

.bm-search {
  display: flex;
  align-items: center;
  gap: 11px;

  min-height: 56px;

  padding: 7px 7px 7px 15px;

  border: 1px solid var(--bm-border);
  border-radius: 17px;

  background: #fff;

  box-shadow:
    0 4px 15px rgba(0, 50, 25, 0.035);

  transition:
    border-color 0.25s ease,
    box-shadow 0.25s ease;
}

.bm-search:focus-within {
  border-color: #86b99a;

  box-shadow:
    0 0 0 4px rgba(0, 83, 45, 0.06);
}

.bm-search-icon {
  flex-shrink: 0;

  color: var(--bm-green);

  font-size: 16px;
}

.bm-search input {
  flex: 1;

  width: 100%;
  min-width: 0;

  padding: 8px 0;

  border: 0;
  outline: none;

  background: transparent;

  color: var(--bm-text);

  font-family: inherit;
  font-size: 16px;

  box-shadow: none;

  appearance: none;
}

.bm-search input::placeholder {
  color: #8a978e;

  font-size: 13px;
}

.bm-search input::-webkit-search-cancel-button {
  display: none;
}

.bm-search-clear {
  flex-shrink: 0;

  padding: 6px;

  border: 0;
  background: transparent;

  color: var(--bm-muted);

  cursor: pointer;
}

.bm-search-submit {
  display: grid;
  place-items: center;

  flex-shrink: 0;

  width: 41px;
  height: 41px;

  border: 0;
  border-radius: 12px;

  background: linear-gradient(
    135deg,
    #00532d,
    #087b45
  );

  color: #fff;

  font-size: 14px;

  cursor: pointer;

  box-shadow:
    0 4px 10px rgba(0, 83, 45, 0.12);
}

/* ==========================================
   FILTER CHIPS
========================================== */

.bm-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
}

.bm-filter-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;

  max-width: 100%;

  padding: 8px 12px;

  border: 1px solid #dcebe0;
  border-radius: 30px;

  background: #eaf4ec;

  color: var(--bm-green);

  font-size: 11px;
  font-weight: 600;

  overflow-wrap: anywhere;
}

.bm-clear-filters {
  padding: 7px 5px;

  border: 0;

  background: transparent;

  color: var(--bm-muted);

  font-size: 11px;
  font-weight: 500;

  cursor: pointer;

  text-decoration: underline;
  text-underline-offset: 3px;
}

/* ==========================================
   RESULTS
========================================== */

.bm-results {
  display: flex;
  flex-direction: column;
  gap: 26px;
}

.bm-section {
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.bm-section-heading {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 10px;
}

.bm-section-kicker {
  display: block;

  margin-bottom: 5px;

  color: var(--bm-green);

  font-size: 9px;
  font-weight: 700;
  letter-spacing: 1.3px;
}

.bm-section-heading h2 {
  margin: 0;

  color: var(--bm-text);

  font-size: 20px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: -0.65px;
}

.bm-result-count {
  flex-shrink: 0;

  padding: 6px 10px;

  border-radius: 20px;

  background: #eaf2eb;

  color: var(--bm-green);

  font-size: 10px;
  font-weight: 600;
}

/* ==========================================
   STORE GRID
========================================== */

.bm-store-grid {
  display: grid;

  grid-template-columns: minmax(0, 1fr);

  gap: 15px;
}

.bm-store-item {
  min-width: 0;
}

/* ==========================================
   PRODUCT GRID
========================================== */

.bm-product-grid {
  display: grid;

  grid-template-columns: repeat(
    2,
    minmax(0, 1fr)
  );

  gap: 12px;

  margin: 0;
}

.bm-product-item {
  min-width: 0;
  height: 100%;
}

.bm-product-item > *,
.bm-store-item > * {
  height: 100%;
}

/* ==========================================
   CATEGORY CARDS
========================================== */

.bm-category-grid {
  display: grid;

  grid-template-columns: repeat(
    2,
    minmax(0, 1fr)
  );

  gap: 12px;
}

.bm-category-card {
  position: relative;

  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 11px;

  min-width: 0;
  min-height: 145px;

  padding: 16px;

  overflow: hidden;

  border: 1px solid var(--bm-border);
  border-radius: 20px;

  background: linear-gradient(
    150deg,
    #fff,
    #f9fcf9
  );

  color: var(--bm-text);

  text-decoration: none;

  box-shadow:
    0 4px 14px rgba(0, 40, 20, 0.035);

  transition:
    border-color 0.25s ease,
    box-shadow 0.25s ease;
}

.bm-category-card::after {
  position: absolute;

  width: 100px;
  height: 100px;

  right: -65px;
  bottom: -60px;

  border-radius: 50%;

  background: rgba(0, 83, 45, 0.04);

  content: '';

  pointer-events: none;
}

.bm-category-card:hover {
  border-color: #bcd7c3;

  box-shadow:
    0 7px 20px rgba(0, 83, 45, 0.07);
}

.bm-category-icon {
  display: grid;
  place-items: center;

  width: 51px;
  height: 51px;

  border-radius: 16px;

  font-size: 22px;
}

.bm-category-card strong {
  color: var(--bm-text);

  font-size: 14px;
  font-weight: 700;
  line-height: 1.4;

  overflow-wrap: anywhere;
}

.bm-category-link {
  display: flex;
  align-items: center;
  gap: 6px;

  margin-top: auto;

  color: var(--bm-green);

  font-size: 10px;
  font-weight: 600;
}

.bm-category-link i {
  font-size: 9px;
}

/* ==========================================
   SKELETON LOADING
========================================== */

.bm-loading {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.bm-loading-heading {
  width: 48%;
  height: 20px;

  border-radius: 7px;

  background: #e8eee8;

  animation: bm-pulse 1.5s ease-in-out infinite;
}

.bm-skeleton-grid {
  display: grid;

  grid-template-columns: repeat(
    2,
    minmax(0, 1fr)
  );

  gap: 12px;
}

.bm-skeleton-stores {
  grid-template-columns: minmax(0, 1fr);
}

.bm-skeleton-card {
  overflow: hidden;

  border: 1px solid var(--bm-border);
  border-radius: 19px;

  background: #fff;
}

.bm-skeleton-image {
  height: 135px;

  background: linear-gradient(
    90deg,
    #edf1ed 25%,
    #f7faf7 50%,
    #edf1ed 75%
  );

  background-size: 200% 100%;

  animation: bm-shimmer 1.6s linear infinite;
}

.bm-skeleton-stores .bm-skeleton-image {
  height: 155px;
}

.bm-skeleton-body {
  display: flex;
  flex-direction: column;
  gap: 10px;

  padding: 14px;
}

.bm-skeleton-body span {
  display: block;

  width: 90%;
  height: 10px;

  border-radius: 6px;

  background: #edf1ed;

  animation: bm-pulse 1.5s ease-in-out infinite;
}

.bm-skeleton-body span:nth-child(2) {
  width: 65%;
}

.bm-skeleton-body span:nth-child(3) {
  width: 40%;
  height: 15px;
}

@keyframes bm-shimmer {
  from {
    background-position: 200% 0;
  }

  to {
    background-position: -200% 0;
  }
}

@keyframes bm-pulse {
  0%,
  100% {
    opacity: 1;
  }

  50% {
    opacity: 0.45;
  }
}

/* ==========================================
   EMPTY AND ERROR STATES
========================================== */

.bm-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;

  padding: 38px 20px;

  border: 1px solid var(--bm-border);
  border-radius: 23px;

  background: #fff;

  text-align: center;
}

.bm-state-icon {
  display: grid;
  place-items: center;

  width: 75px;
  height: 75px;

  margin-bottom: 5px;

  border-radius: 24px;

  background: linear-gradient(
    135deg,
    #e8f5eb,
    #dceee0
  );

  color: var(--bm-green);

  font-size: 29px;
}

.bm-state h3 {
  margin: 0;

  color: var(--bm-text);

  font-size: 20px;
  font-weight: 800;
  letter-spacing: -0.6px;
}

.bm-state p {
  max-width: 250px;

  margin: 0;

  color: var(--bm-muted);

  font-size: 13px;
  line-height: 1.7;

  overflow-wrap: anywhere;
}

.bm-error .bm-state-icon {
  background: #fff0e2;

  color: #b87932;
}

.bm-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;

  min-height: 44px;

  margin-top: 7px;
  padding: 12px 19px;

  border: 0;
  border-radius: 13px;

  background: linear-gradient(
    135deg,
    #00532d,
    #087b45
  );

  color: #fff;

  font-size: 12px;
  font-weight: 600;

  text-decoration: none;

  cursor: pointer;
}

/* ==========================================
   PAGINATION
========================================== */

.bm-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 15px;

  padding: 12px;

  border: 1px solid var(--bm-border);
  border-radius: 17px;

  background: #fff;
}

.bm-page-button {
  display: grid;
  place-items: center;

  width: 42px;
  height: 42px;

  border: 0;
  border-radius: 12px;

  background: var(--bm-green);

  color: #fff;

  font-size: 13px;

  cursor: pointer;
}

.bm-page-button:disabled {
  background: #edf1ed;

  color: #aab5ac;

  cursor: not-allowed;
}

.bm-page-info {
  display: flex;
  align-items: center;
  gap: 8px;

  color: var(--bm-muted);

  font-size: 12px;
}

.bm-page-info strong {
  display: grid;
  place-items: center;

  min-width: 32px;
  height: 32px;

  border-radius: 10px;

  background: #e8f2ea;

  color: var(--bm-green);

  font-size: 14px;
  font-weight: 800;
}

/* ==========================================
   END NOTE
========================================== */

.bm-end-note {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 13px;

  padding: 5px 0;

  color: #a8bcae;

  font-size: 13px;
}

.bm-end-note span {
  width: 45px;
  height: 1px;

  background: #dce6de;
}

/* ==========================================
   ACCESSIBILITY
========================================== */

.bm-page button:focus-visible,
.bm-category-card:focus-visible,
.bm-primary:focus-visible {
  outline: 2px solid #008d45;
  outline-offset: 3px;
}

/* ==========================================
   RESPONSIVE DESIGN
========================================== */

@media (max-width: 360px) {
  .bm-hero {
    min-height: 150px;

    padding: 19px 15px;
  }

  .bm-hero-copy {
    width: 76%;
  }

  .bm-hero h1 {
    font-size: 23px;
  }

  .bm-hero-art {
    right: 11px;

    width: 65px;
    height: 65px;

    margin-top: -32px;
  }

  .bm-art-circle {
    width: 65px;
    height: 65px;

    border-radius: 21px;

    font-size: 28px;
  }

  .bm-eyebrow {
    font-size: 8px;
    letter-spacing: 1px;
  }

  .bm-hero p {
    font-size: 11px;
  }

  .bm-category-card {
    padding: 13px;
  }

  .bm-product-grid {
    gap: 9px;
  }

  .bm-section-heading h2 {
    font-size: 18px;
  }

  .bm-search input::placeholder {
    font-size: 11px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bm-page *,
  .bm-page *::before,
  .bm-page *::after {
    animation: none !important;
    transition: none !important;
  }
}
</style>
