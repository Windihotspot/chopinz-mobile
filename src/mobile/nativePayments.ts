import {Capacitor} from '@capacitor/core'
import {Browser} from '@capacitor/browser'
import {App} from '@capacitor/app'
import type {Router} from 'vue-router'
export async function openPayment(url:string){const parsed=new URL(url);if(parsed.protocol!=='https:')throw Error('Invalid payment URL');if(Capacitor.isNativePlatform())await Browser.open({url});else window.location.assign(url)}
export async function installNativePayments(router:Router){if(!Capacitor.isNativePlatform())return;const origin=import.meta.env.VITE_PAYMENT_RETURN_ORIGIN;async function accept(raw:string){const u=new URL(raw);if(!origin||u.origin!==new URL(origin).origin)return;if(!['/result','/account/wallet/funding-result'].includes(u.pathname))return;await Browser.close().catch(()=>{});await router.push(u.pathname+u.search)}await App.addListener('appUrlOpen',e=>{void accept(e.url)});const launch=await App.getLaunchUrl();if(launch)await accept(launch.url);await App.addListener('backButton',({canGoBack})=>{if(canGoBack)router.back();else if(router.currentRoute.value.path!=='/')void router.replace('/')})}
