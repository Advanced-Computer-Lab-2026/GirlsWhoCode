import {useState,useEffect} from 'react';
import api from '../../lib/api.js';
export default function useStaffDesk(){
 const [items,setItems]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[revision,reload]=useState(0);
 useEffect(()=>{const c=new AbortController();setError('');api.get('/staff-desk',{signal:c.signal}).then(r=>{if(!c.signal.aborted)setItems(r.data.data);}).catch(()=>{if(!c.signal.aborted)setError('Could not load your personal items.');});return()=>c.abort();},[revision]);
 async function save(value,id){setBusy(true);setError('');try{const r=id?await api.patch(`/staff-desk/${id}`,value):await api.post('/staff-desk',value);setItems(old=>id?old.map(i=>i._id===id?r.data.data:i):[...(old??[]),r.data.data]);return true;}catch(e){setError(e.response?.data?.error?.message??'Could not save. Try again.');return false;}finally{setBusy(false);}}
 async function remove(id){setBusy(true);setError('');try{await api.delete(`/staff-desk/${id}`);setItems(old=>old.filter(i=>i._id!==id));return true;}catch{setError('Could not remove item. Try again.');return false;}finally{setBusy(false);}}
 return {items,error,busy,save,remove,retry:()=>reload(n=>n+1)};
}
