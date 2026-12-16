import { defineStore } from 'pinia'
import { ref } from 'vue'
import { BusinessService,type Business,type Membership } from '@/services/business'
export const useBusinessStore=defineStore('chopinz-business',()=>{const businesses=ref<Membership[]>([]);const current=ref<Business|null>(null);async function list(){businesses.value=(await BusinessService.list()).businesses;return businesses.value}async function load(id:string){current.value=(await BusinessService.get(id)).business;return current.value}return {businesses,current,list,load}})
