import http from './http.js';
const root='/advising-connect';
export async function ac(path,method='get',data,config={}){return (await http({url:root+path,method,data,...config})).data.data;}
export async function voiceBlob(path){return (await http.get(root+path,{responseType:'blob'})).data;}
