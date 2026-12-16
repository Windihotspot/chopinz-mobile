import {ref} from 'vue'
import axios from 'axios'
export function useTask(){const busy=ref(false),error=ref(''),notice=ref('');async function run(fn:()=>Promise<void>,message=''){if(busy.value)return;busy.value=true;error.value='';notice.value='';try{await fn();notice.value=message}catch(e){error.value=axios.isAxiosError(e)?String(e.response?.data?.message||e.response?.data?.error||e.message):e instanceof Error?e.message:'Something went wrong'}finally{busy.value=false}}return {busy,error,notice,run}}
