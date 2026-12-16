import Api from './api'
export const adminGet=(section:string,page=1)=>Api.get<any>('/cz-administration/platform',{params:{section,page}})
export const adminPost=(section:string,body:unknown)=>Api.post<any>('/cz-administration/platform?section='+encodeURIComponent(section),body)
