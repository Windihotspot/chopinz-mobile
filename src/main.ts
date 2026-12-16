import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { IonicVue } from '@ionic/vue'
import '@ionic/vue/css/core.css'
import '@ionic/vue/css/normalize.css'
import '@ionic/vue/css/structure.css'
import '@ionic/vue/css/typography.css'
import './mobile/mobile.css'
import { installMotion } from './mobile/motion'
import { installNativePayments } from './mobile/nativePayments'

import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import AOS from 'aos'

import 'vuetify/styles'
import 'aos/dist/aos.css'
import '@fortawesome/fontawesome-free/css/all.min.css'
import './style.css'
import { createPinia } from 'pinia'
const vuetify = createVuetify({
  components,
  directives,

  theme: {
    defaultTheme: 'chopinzLight',

    themes: {
      chopinzLight: {
        dark: false,

        colors: {
          primary: '#00532D',
          secondary: '#00B52D',
          background: '#F7F9F7',
          surface: '#FFFFFF',
          success: '#00A536',
          error: '#DC2626',
          warning: '#F59E0B',
          info: '#0284C7'
        }
      }
    }
  }
})

const app = createApp(App)
const pinia = createPinia()

// Register Pinia first
app.use(pinia)

app.use(IonicVue)
app.use(router)
app.use(vuetify)

router.isReady().then(() => {
  app.mount('#app')
  installMotion(router)
  void installNativePayments(router)
})

AOS.init({
  duration: 650,
  easing: 'ease-out-cubic',
  once: true,
  offset: 0,
  disable: () => matchMedia('(prefers-reduced-motion: reduce)').matches
})