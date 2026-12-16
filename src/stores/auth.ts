import { defineStore } from 'pinia'
import { ref } from 'vue'
import { supabase } from '@/services/supabase'
import { BusinessService, type Me } from '@/services/business'
export const useAuthStore=defineStore('chopinz-auth',()=>{const me=ref<Me|null>(null);async function refresh(){me.value=(await BusinessService.me());return me.value}async function login(email:string,password:string){const {error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;return refresh()}async function logout(){const {error}=await supabase.auth.signOut();if(error)throw error;me.value=null}return {me,refresh,login,logout}})
