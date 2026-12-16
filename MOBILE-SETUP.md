# Chopinz mobile

This is a separate adaptation of the supplied source. All existing source routes, services, stores, pages, and Supabase functions/migrations are retained. The customer shell uses Ionic Page/Header/Content/Footer, with bottom navigation and pull-to-refresh. Seller/admin screens are retained as responsive web screens, not individually redesigned. Existing Vue Router is intentionally retained to preserve route names and guards. GSAP provides shared page and tap motion; AOS remains on existing content. The dashboard wallet uses the authenticated balance endpoint, not mock data. Checkout address/quote and wallet gateway fields use Vuetify selects; other existing forms retain their controls with mobile styling. No new database migration is required.

## Setup (Node 22, Android Studio and JDK 21)
1. Copy `.env.example` to `.env`, set the public Supabase URL and anon key. Never put service role or gateway secrets here.
2. `npm install` (updates the inherited lockfile for new Ionic/Capacitor dependencies).
3. `npm run dev` for browser preview; `npm run build` for production assets.
4. `npx cap add android` (once), then `npm run android`.
5. In Android Studio build a debug APK, or run `cd android` then `./gradlew assembleDebug` (Windows: `gradlew.bat assembleDebug`). For iOS use macOS/Xcode, `npx cap add ios`, `npm run ios`.

## Payments and deep links — required before release
Native hosted checkout opens with Capacitor Browser. Existing server-side callback URLs must remain HTTPS. Configure Android verified App Links and iOS Universal Links for your owned callback host, with paths `/result` and `/account/wallet/funding-result`, matching `VITE_PAYMENT_RETURN_ORIGIN`. Publish assetlinks.json and apple-app-site-association for your actual signing identity/team; these cannot be generated accurately without those details. Configure `PAYMENT_RETURN_URL` and `WALLET_RETURN_URL` in Supabase to the corresponding HTTPS routes. The native listener validates the origin/path and routes callback parameters to existing verification pages. Test success, failure, cancellation, browser dismissal and cold starts. Do not mark an order paid from a callback alone. Ensure backend CORS allows the native app origins if needed. Existing provider query in the uploaded `_shared/checkout.ts` already includes wallet; if production still excludes it, verify deployment and database project. No production backend was changed.

## Validation status
Source adapted and ZIP checked; dependency install/build and device tests not performed because packages are not cached in this environment. Native projects are generated locally by Capacitor. Original source may have existing issues. This is a migration starter, not a release-tested APK. Review all role-specific workflows, authentication, payment and responsive screens before release.
