<script setup lang="ts">
const links = [
  ['profile', 'My profile', 'fa-user'],
  ['orders', 'My orders', 'fa-receipt'],
  ['wallet', 'My wallet', 'fa-wallet'],
  ['addresses', 'Addresses', 'fa-location-dot'],
  ['wishlist', 'Wishlist', 'fa-heart'],
  ['recently-viewed', 'Recently viewed', 'fa-clock-rotate-left'],
  ['notifications', 'Notifications', 'fa-bell']
]
</script>

<template>
  <section class="cz-account">
    <div class="cz-account-heading">
      <span class="cz-kicker">YOUR CHOPINZ</span>
      <h1>Make yourself at home.</h1>
      <p>Manage your shopping experience in one place.</p>
    </div>

    <div class="mp-account">
      <aside class="mp-panel cz-account-nav">
        <h2>My account</h2>

        <router-link v-for="item in links" :key="item[0]" :to="'/account/' + item[0]">
          <i :class="['fa-solid', item[2]]" />
          {{ item[1] }}
        </router-link>
      </aside>

      <div class="cz-account-body">
        <router-view />
      </div>
    </div>
  </section>
</template>
