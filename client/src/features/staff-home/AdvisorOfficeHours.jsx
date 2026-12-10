import {useState,useRef} from 'react';
import {toast} from 'sonner';
import {Clock} from 'lucide-react';
import {Button} from '../../components/ui/button.jsx';
import {ac} from '../../api/advisingConnect.js';
import {OfficeHoursBuilder} from '../advising-connect/AdvisingConnect.jsx';

export default function AdvisorOfficeHours(){
 const [data,setData]=useState(null),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const lock=useRef(false);
 const open=async()=>{if(lock.current)return;lock.current=true;setLoading(true);try{const result=await ac('/office-hours');setError('');setData({hours:result?.windows??[],duration:result?.duration??30});}catch(e){toast.error(e.response?.data?.error?.message||'Could not load office hours.');}finally{lock.current=false;setLoading(false);}};
 const save=async(windows,duration)=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await ac('/office-hours','put',{windows,duration});setData(null);toast.success('Office hours updated successfully.');}catch(e){setError(e.response?.data?.error?.message||'Could not save office hours.');}finally{lock.current=false;setBusy(false);}};
 return <><Button type="button" variant="outline" size="sm" aria-haspopup="dialog" aria-expanded={Boolean(data)} disabled={loading} onClick={open}><Clock size={14}/>{loading?'Loading…':'Manage office hours'}</Button>{data&&<OfficeHoursBuilder hours={data.hours} duration={data.duration} busy={busy} error={error} onClose={()=>{if(!lock.current)setData(null)}} onSave={save}/>}</>;
}
