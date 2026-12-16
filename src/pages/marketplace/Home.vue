<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, nextTick } from 'vue'
import gsap from 'gsap'
import HomeWallet from '@/mobile/HomeWallet.vue'
import AOS from 'aos'
import { get, errorText } from '@/services/marketplace'
import ProductCard from '@/components/marketplace/ProductCard.vue'
import StoreCard from '@/components/marketplace/StoreCard.vue'
const root = ref<HTMLElement | null>(null)
const data = ref<any>({ stores: [], products: [], categories: [] })
const loading = ref(true),
  error = ref('')
const assets = import.meta.glob('/src/assets/marketplace/*', {
  eager: true,
  query: '?url',
  import: 'default'
}) as Record<string, string>
const image = (name: string) => assets['/src/assets/marketplace/' + name]
const categories = [
  {
    name: 'Food',
    description: 'Good food, great moments.',
    file: 'food.webp',
    icon: 'fa-utensils',
    match: /food|restaurant|cafe/i
  },
  {
    name: 'Grocery',
    description: 'Fresh finds for every day.',
    file: 'grocery.webp',
    icon: 'fa-carrot',
    match: /grocery|groceries|supermarket/i
  },
  {
    name: 'Retail',
    description: 'Discover your next favourite.',
    file: 'retail.webp',
    icon: 'fa-bag-shopping',
    match: /retail/i
  },
  {
    name: 'Wholesale',
    description: 'More for your business.',
    file: 'wholesale.webp',
    icon: 'fa-boxes-stacked',
    match: /wholesale/i
  }
]
function categoryLink(c: (typeof categories)[number]) {
  const found = data.value.categories.find((x: any) => c.match.test(x.name))
  return found
    ? { name: 'marketplace-stores', query: { category_id: found.id } }
    : { name: 'marketplace-categories' }
}
const steps = [
  {
    title: 'Discover.',
    text: 'Explore products and independent stores in one place.',
    icon: 'fa-magnifying-glass'
  },
  {
    title: 'Make it yours.',
    text: 'Choose your favourites and check out securely.',
    icon: 'fa-basket-shopping'
  },
  {
    title: 'Get it your way.',
    text: 'Choose pickup or delivery where available.',
    icon: 'fa-location-dot'
  }
]
async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await get('marketplace-home', { limit: 12 })
    data.value = {
      stores: result.stores || [],
      products: result.products || [],
      categories: result.categories || []
    }
  } catch (e) {
    error.value = errorText(e)
  } finally {
    loading.value = false
    await nextTick()
    AOS.refreshHard()
  }
}
let ctx: gsap.Context | undefined
onMounted(() => {
  if (root.value && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    ctx = gsap.context(() => {
      gsap.from('.cz-intro', {
        y: 28,
        opacity: 0,
        duration: 0.85,
        stagger: 0.13,
        ease: 'power3.out',
        clearProps: 'opacity,transform'
      })
      gsap.from('.cz-hero-photo', {
        scale: 0.94,
        opacity: 0,
        duration: 1.1,
        ease: 'power2.out',
        clearProps: 'opacity,transform'
      })
      gsap.to('.cz-float-note', {
        y: -9,
        duration: 2.2,
        yoyo: true,
        repeat: -1,
        ease: 'sine.inOut'
      })
    }, root.value)
  }
  void load()
})
onBeforeUnmount(() => ctx?.revert())
</script>
<template>
  <div ref="root" class="cz-home">
    <HomeWallet />
    <section class="cz-hero">
      <div class="cz-hero-copy">
        <span class="cz-kicker cz-intro"
          ><i class="fa-solid fa-circle" /> YOUR EVERYDAY MARKETPLACE</span
        >
        <h1 class="cz-intro">Good things.<br />Great finds.<br /><em>All in one place.</em></h1>
        <p class="cz-intro">
          From your favourite meals to everyday essentials, discover a better way to shop with
          businesses around you.
        </p>
        <div class="cz-cta cz-intro">
          <router-link class="cz-primary" to="/stores"
            >Explore stores <i class="fa-solid fa-arrow-up-right-from-square" /></router-link
          ><router-link class="cz-secondary" to="/products"
            >Shop products <i class="fa-solid fa-arrow-right"
          /></router-link>
        </div>
        <div class="cz-mini cz-intro">Food <span /> Grocery <span /> Retail <span /> Wholesale</div>
      </div>
      <div class="cz-hero-visual">
        <div class="cz-hero-photo">
          <img
            v-if="image('Hero-market.jpg')"
            :src="image('Hero-market.jpg')"
            alt="Fresh food and everyday shopping essentials"
            fetchpriority="high"
          /><i v-else class="fa-solid fa-basket-shopping cz-art-icon" />
        </div>
        <div class="cz-small-photo">
          <img
            v-if="image('Hero-food.jpg')"
            :src="image('Hero-food.jpg')"
            alt="Freshly prepared meal"
          /><i v-else class="fa-solid fa-utensils" />
        </div>
        <div class="cz-float-note">
          <i class="fa-solid fa-bag-shopping" />
          <div><strong>Shop your way.</strong><small>Discover something new.</small></div>
        </div>
      </div>
    </section>
    <section class="cz-manifesto" data-aos="fade-up">
      <span class="cz-kicker">WHY CHOPINZ</span>
      <h2>Life is busy.<br />Shopping shouldn't be.</h2>
      <p>
        One place to discover local businesses, find the things you love and shop on your own terms.
      </p>
    </section>
    <section class="cz-section">
      <div class="cz-section-head" data-aos="fade-up">
        <div>
          <span class="cz-kicker">01 / EXPLORE</span>
          <h2>What are you shopping for?</h2>
        </div>
        <router-link to="/categories"
          >All categories <i class="fa-solid fa-arrow-right"
        /></router-link>
      </div>
      <div class="cz-category-grid">
        <router-link
          v-for="(c, i) in categories"
          :key="c.name"
          :to="categoryLink(c)"
          class="cz-category"
          data-aos="fade-up"
          :data-aos-delay="i * 70"
          ><div class="cz-category-photo">
            <img v-if="image(c.file)" :src="image(c.file)" :alt="c.name" loading="lazy" /><i
              v-else
              :class="['fa-solid', c.icon]"
            />
          </div>
          <div class="cz-category-copy">
            <small>0{{ i + 1 }}</small>
            <h3>{{ c.name }}</h3>
            <p>{{ c.description }}</p>
            <span class="cz-arrow"><i class="fa-solid fa-arrow-up-right-from-square" /></span></div
        ></router-link>
      </div>
    </section>
    <p v-if="error" class="mp-error" role="alert">
      {{ error }} <button @click="load">Retry</button>
    </p>
    <div v-if="loading" class="mp-skeleton-grid" aria-label="Loading marketplace">
      <div v-for="i in 6" :key="i" class="mp-skeleton" />
    </div>
    <template v-else-if="!error"
      ><section class="cz-section">
        <div class="cz-section-head" data-aos="fade-up">
          <div>
            <span class="cz-kicker">02 / DISCOVER</span>
            <h2>Meet your local favourites.</h2>
          </div>
          <router-link to="/stores">All stores <i class="fa-solid fa-arrow-right" /></router-link>
        </div>
        <div class="mp-store-grid">
          <StoreCard v-for="s in data.stores" :key="s.id" :store="s" />
        </div>
        <p v-if="!data.stores.length" class="mp-empty">New stores are coming soon.</p>
      </section>
      <section class="cz-section">
        <div class="cz-section-head" data-aos="fade-up">
          <div>
            <span class="cz-kicker">03 / SHOP</span>
            <h2>Find something you love.</h2>
          </div>
          <router-link to="/products"
            >All products <i class="fa-solid fa-arrow-right"
          /></router-link>
        </div>
        <div class="mp-grid">
          <ProductCard v-for="p in data.products" :key="p.id" :product="p" />
        </div>
        <p v-if="!data.products.length" class="mp-empty">No published products yet.</p>
      </section></template
    >
    <section class="cz-journey" data-aos="fade-up">
      <div>
        <span class="cz-kicker">SIMPLE BY DESIGN</span>
        <h2>From discovery<br />to your doorstep.</h2>
        <div v-for="(s, i) in steps" :key="s.title" class="cz-step">
          <span>0{{ i + 1 }}</span>
          <div>
            <h3>{{ s.title }}</h3>
            <p>{{ s.text }}</p>
          </div>
          <i :class="['fa-solid', s.icon]" />
        </div>
        <router-link class="cz-primary" to="/stores"
          >Start shopping <i class="fa-solid fa-arrow-right"
        /></router-link>
      </div>
      <div class="cz-journey-photo">
        <img
          v-if="image('shopping-journey.webp')"
          :src="image('shopping-journey.webp')"
          alt="Shopping bags ready for collection"
          loading="lazy"
        /><i v-else class="fa-solid fa-bag-shopping cz-art-icon" />
      </div>
    </section>
    <section class="cz-sell" data-aos="fade-up">
      <div>
        <span class="cz-kicker">FOR BUSINESSES</span>
        <h2>Your business.<br />A bigger opportunity.</h2>
        <p>Reach new customers and manage your store with Chopinz.</p>
        <router-link class="cz-primary" to="/seller/register"
          >Become a seller <i class="fa-solid fa-arrow-right"
        /></router-link>
      </div>
      <div class="cz-sell-photo">
        <img
          v-if="image('seller.webp')"
          :src="image('seller.webp')"
          alt="Local business owner"
          loading="lazy"
        /><i v-else class="fa-solid fa-store cz-art-icon" />
      </div>
    </section>
  </div>
</template>
