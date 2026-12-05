import {useEffect,useRef,useState} from 'react';
import {ac,voiceBlob} from '../../api/advisingConnect.js';

import { useAcademicTerms } from '../student-scheduling/useAcademicTerms.js';
import './AdvisingConnect.css';
import {SkeletonLine, SkeletonRows} from '../../components/shared/ApprovedSkeletons.jsx';
import AdvisorPageHeader from '../../components/advising/AdvisorPageHeader.jsx';
import {Button} from '../../components/ui/button';
import {Input} from '../../components/ui/input';

import {
    MessagesSquare,
    CalendarDays,
    ListChecks,
    Mic,
    Send,
    Search,
    LockKeyhole,
    Play,
    Pause,
    Trash2
} from 'lucide-react';
const stamp=d=>new Date(d).toLocaleString('en-GB',{timeZone:'Africa/Cairo'});


function LiveVoiceRecording({ stream, onStop }) {
    const [bars, setBars] = useState(
        Array(48).fill(8)
    );

    const [elapsed, setElapsed] = useState(0);

    useEffect(() => {
        if (!stream) return;

        let context;
        let source;
        let analyser;
        let frame;
        let active = true;

        const startedAt = performance.now();

        const timer = setInterval(() => {
            setElapsed(
                Math.floor(
                    (performance.now() - startedAt) / 1000
                )
            );
        }, 200);

        async function setupWaveform() {
            try {
                const AudioContextClass =
                    window.AudioContext ||
                    window.webkitAudioContext;

                if (!AudioContextClass) return;

                context = new AudioContextClass();

                source =
                    context.createMediaStreamSource(stream);

                analyser = context.createAnalyser();

                analyser.fftSize = 256;

                source.connect(analyser);

                await context.resume();

                if (!active) return;

                const samples = new Float32Array(
                    analyser.fftSize
                );

                let lastUpdate = 0;

                function animate(now) {
                    if (!active) return;

                    if (now - lastUpdate >= 65) {
                        analyser.getFloatTimeDomainData(
                            samples
                        );

                        let sum = 0;

                        for (let i = 0; i < samples.length; i++) {
                            sum += samples[i] * samples[i];
                        }

                        const rms = Math.sqrt(
                            sum / samples.length
                        );

                        const height = Math.min(
                            100,
                            Math.max(8, rms * 350)
                        );

                        setBars(previous => [
                            ...previous.slice(1),
                            height
                        ]);

                        lastUpdate = now;
                    }

                    frame = requestAnimationFrame(animate);
                }

                frame = requestAnimationFrame(animate);

            } catch {
                // Recording continues even if the browser
                // cannot generate the live waveform.
            }
        }

        setupWaveform();

        return () => {
            active = false;

            clearInterval(timer);

            cancelAnimationFrame(frame);

            source?.disconnect();
            analyser?.disconnect();

            if (context && context.state !== 'closed') {
                context.close().catch(() => {});
            }
        };

    }, [stream]);

    const formatTime = seconds => {
        const minutes = Math.floor(seconds / 60);

        const remaining = seconds % 60;

        return `${minutes}:${String(remaining).padStart(2, '0')}`;
    };

    return (
        <div className="ac-live-recording">

            <div className="ac-live-recording-header">

                <div className="ac-live-recording-status">

                    <span className="ac-recording-dot" />

                    <span>Recording voice note</span>

                </div>

                <span className="ac-recording-timer">
                    {formatTime(elapsed)}
                </span>

            </div>

            <div className="ac-live-recording-body">

                <div
                    className="ac-live-waveform"
                    aria-hidden="true"
                >
                    {bars.map((height, index) => (
                        <span
                            key={index}
                            className="ac-live-waveform-bar"
                            style={{
                                height: `${height}%`
                            }}
                        />
                    ))}
                </div>

                <button
                    type="button"
                    className="ac-recording-stop"
                    onClick={onStop}
                    aria-label="Stop recording"
                    title="Stop recording"
                >
                    <span className="ac-stop-square" />
                </button>

            </div>

            <div className="ac-live-recording-footer">
                Maximum recording duration: 1 minute
            </div>

        </div>
    );
}


function Voice({ path }) {
    const audioRef = useRef(null);

    const [url, setUrl] = useState('');
    const [error, setError] = useState('');
    const [playing, setPlaying] = useState(false);
    const [duration, setDuration] = useState(0);
    const [currentTime, setCurrentTime] = useState(0);
    const [waveform, setWaveform] = useState([]);

    const BAR_COUNT = 40;

    useEffect(() => {
        let active = true;
        let objectUrl = '';
        let audioContext = null;

        setUrl('');
        setError('');
        setPlaying(false);
        setDuration(0);
        setCurrentTime(0);
        setWaveform([]);

        async function loadAudio() {
            try {
                // Preserve existing authenticated audio retrieval
                const blob = await voiceBlob(path);

                if (!active) return;

                objectUrl = URL.createObjectURL(blob);
                setUrl(objectUrl);

                // Generate waveform from actual audio samples
                try {
                    const AudioContextClass =
                        window.AudioContext ||
                        window.webkitAudioContext;

                    if (!AudioContextClass) return;

                    audioContext = new AudioContextClass();

                    const buffer = await blob.arrayBuffer();

                    const decoded =
                        await audioContext.decodeAudioData(buffer);

                    if (!active) return;

                    const samples = decoded.getChannelData(0);

                    const bars = Array.from(
                        { length: BAR_COUNT },
                        (_, index) => {
                            const start = Math.floor(
                                index * samples.length / BAR_COUNT
                            );

                            const end = Math.floor(
                                (index + 1) *
                                samples.length / BAR_COUNT
                            );

                            let sum = 0;

                            for (let j = start; j < end; j++) {
                                sum += samples[j] * samples[j];
                            }

                            return Math.sqrt(
                                sum / Math.max(1, end - start)
                            );
                        }
                    );

                    const max = Math.max(...bars, 0.001);

                    setWaveform(
                        bars.map(value =>
                            Math.max(10, (value / max) * 100)
                        )
                    );

                    setDuration(decoded.duration);

                } catch {
                    // Audio remains playable even if waveform
                    // generation is unsupported.
                } finally {
                    if (
                        audioContext &&
                        audioContext.state !== 'closed'
                    ) {
                        await audioContext.close().catch(() => {});
                    }
                }

            } catch {
                if (active) {
                    setError('Voice note unavailable');
                }
            }
        }

        loadAudio();

        return () => {
            active = false;

            if (objectUrl) {
                URL.revokeObjectURL(objectUrl);
            }

            if (
                audioContext &&
                audioContext.state !== 'closed'
            ) {
                audioContext.close().catch(() => {});
            }
        };

    }, [path]);

    const togglePlayback = async () => {
        const audio = audioRef.current;

        if (!audio) return;

        if (!audio.paused) {
            audio.pause();
            return;
        }

        try {
            if (
                audio.ended ||
                (duration > 0 && audio.currentTime >= duration)
            ) {
                audio.currentTime = 0;
            }

            await audio.play();

        } catch {
            setError('Could not play voice note');
        }
    };

    const seek = event => {
        const audio = audioRef.current;

        if (!audio || !duration) return;

        const nextTime = Number(event.target.value);

        audio.currentTime = nextTime;
        setCurrentTime(nextTime);
    };

    const updateDuration = () => {
        const value = audioRef.current?.duration;

        if (Number.isFinite(value) && value > 0) {
            setDuration(value);
        }
    };

    const formatTime = seconds => {
        const safeSeconds = Number.isFinite(seconds)
            ? Math.max(0, Math.floor(seconds))
            : 0;

        const minutes = Math.floor(safeSeconds / 60);
        const remaining = safeSeconds % 60;

        return `${minutes}:${String(remaining).padStart(2, '0')}`;
    };

    const progress = duration > 0
        ? Math.min(1, currentTime / duration)
        : 0;

    const bars = waveform.length
        ? waveform
        : Array(BAR_COUNT).fill(12);

    if (error) {
        return (
            <span className="ac-voice-error" role="status">
                {error}
            </span>
        );
    }

    return (
        <div className="ac-voice-message">

            <audio
                ref={audioRef}
                src={url || undefined}
                preload="metadata"
                onLoadedMetadata={updateDuration}
                onDurationChange={updateDuration}
                onTimeUpdate={() => {
                    setCurrentTime(
                        audioRef.current?.currentTime || 0
                    );
                }}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => {
                    setPlaying(false);

                    if (audioRef.current) {
                        audioRef.current.currentTime = 0;
                    }

                    setCurrentTime(0);
                }}
                onError={() => {
                    if (url) {
                        setError('Voice note unavailable');
                    }
                }}
            />

            <button
                type="button"
                className="ac-voice-play"
                onClick={togglePlayback}
                disabled={!url}
                aria-label={
                    playing
                        ? 'Pause voice note'
                        : 'Play voice note'
                }
            >
                {playing
                    ? <Pause size={17} fill="currentColor" />
                    : <Play size={17} fill="currentColor" />
                }
            </button>

            <div className="ac-voice-content">

                <div className="ac-voice-track">

                    <div
                        className="ac-voice-waveform"
                        aria-hidden="true"
                    >
                        {bars.map((height, index) => (
                            <span
                                key={index}
                                className={
                                    'ac-voice-bar' +
                                    (
                                        index / BAR_COUNT < progress
                                            ? ' ac-voice-bar-played'
                                            : ''
                                    )
                                }
                                style={{
                                    height: `${height}%`
                                }}
                            />
                        ))}
                    </div>

                    <input
                        type="range"
                        className="ac-voice-seek"
                        min={0}
                        max={duration || 1}
                        step={0.01}
                        value={Math.min(
                            currentTime,
                            duration || 1
                        )}
                        onChange={seek}
                        disabled={!url || !duration}
                        aria-label="Voice note playback position"
                        aria-valuetext={
                            `${formatTime(currentTime)} of ${formatTime(duration)}`
                        }
                    />

                </div>

                <div className="ac-voice-details">

                    <span>
                        {!url
                            ? 'Loading…'
                            : playing || currentTime > 0
                                ? formatTime(currentTime)
                                : formatTime(duration)
                        }
                    </span>

                    <Mic size={13} strokeWidth={1.7} />

                </div>

            </div>

        </div>
    );
}

function InlineError({message}) {
    return message ? <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{message}</p> : null;
}
function ChatLoading() {
    return <div role="status" aria-label="Loading messages" aria-busy="true" className="space-y-4 w-full">
        {[0,1,2,3,4].map(i => <div key={i} className={'flex '+(i%2?'justify-end':'justify-start')}><div className="rounded-xl border border-border p-3 space-y-2 w-3/5"><SkeletonLine height={15}/><SkeletonLine width="65%" height={12}/></div></div>)}
    </div>;
}

export default function AdvisingConnect({advisor=false}){const [rows,setRows]=useState([]),[id,setId]=useState(''),[messages,setMessages]=useState([]),[tasks,setTasks]=useState([]),[appointments,setAppointments]=useState([]),[text,setText]=useState(''),[query,setQuery]=useState(''),[reply,setReply]=useState(null),[tab,setTab]=useState('Messages'),[error,setError]=useState(''),[busy,setBusy]=useState(false),[typing,setTyping]=useState(false),[audio,setAudio]=useState(null),[recording,setRecording]=useState(false),[term,setTerm]=useState(''),[date,setDate]=useState(''),[slots,setSlots]=useState([]),[description,setDescription]=useState(''),[deadline,setDeadline]=useState(''),[hours,setHours]=useState([{day:1,start:'09:00',end:'12:00'}]),[duration,setDuration]=useState(30),[reschedule,setReschedule]=useState(null);const recorder=useRef(null),timer=useRef(null),stream=useRef(null);const base='/conversations/'+id;const rowsRef=useRef(rows);rowsRef.current=rows;const selected=rows.find(c=>c.id===id);const {terms,status:termStatus}=useAcademicTerms();
const [inlineErrors,setInlineErrors]=useState({});
const clearInline=key=>setInlineErrors(old=>({...old,[key]:''}));
const run=async(fn,key)=>{setBusy(true);setError('');if(key)clearInline(key);try{await fn()}catch(e){const message=e.response?.data?.error?.message||e.message||'Request failed';if(key)setInlineErrors(old=>({...old,[key]:message}));else setError(message)}finally{setBusy(false)}};
const [sending,setSending]=useState(false);
const [debouncedQuery,setDebouncedQuery]=useState('');
const [messageResult,setMessageResult]=useState(null);
useEffect(()=>{const timeout=setTimeout(()=>setDebouncedQuery(query),300);return()=>clearTimeout(timeout)},[query]);
const resultCurrent=messageResult?.id===id && messageResult?.query===query;
const messageLoading=Boolean(id)&&(!resultCurrent||query!==debouncedQuery);
const messageFailed=resultCurrent&&messageResult.failed;
const visibleMessages=messageResult?.id===id?messages:[];
const messageStatus=messageLoading?(query?'Searching messages…':'Loading messages…'):messageFailed?'Could not load messages. Retrying…':visibleMessages.length===0?(query?'No matching messages found.':'Start your private advising conversation.'):null;
const sendLock=useRef(false), messageRevision=useRef(0), currentChat=useRef(id), currentQuery=useRef(query), typingAt=useRef(0);
currentChat.current=id;currentQuery.current=query;
const sendText=async(e)=>{
 e.preventDefault();
 if(!id||!text.trim()||sendLock.current)return;
 const target=id, draft=text, replyId=reply;
 sendLock.current=true;setSending(true);setError('');clearInline('message');
 try{
  const saved=await ac('/conversations/'+target+'/messages','post',{text:draft,...(replyId?{replyTo:replyId}:{})});
  if(currentChat.current===target){
   messageRevision.current++;
   if(saved?.id&&(!currentQuery.current||saved.text?.toLowerCase().includes(currentQuery.current.toLowerCase())))setMessages(old=>old.some(m=>m.id===saved.id)?old:[...old,saved]);
   setText(old=>old===draft?'':old);setReply(old=>old===replyId?null:old);
  }
 }catch(e){if(currentChat.current===target)setInlineErrors(old=>({...old,message:e.response?.data?.error?.message||e.message||'Message could not be sent.'}));}
 finally{sendLock.current=false;setSending(false);}
};
const sendVoice = async () => {
    if (!id || !audio || busy || sendLock.current) return;

    const target = id;
    const recordingBlob = audio;

    sendLock.current = true;

    try {
        await run(async () => {
            const saved = await ac(
                '/conversations/' + target + '/voice',
                'post',
                recordingBlob,
                {
                    headers: {
                        'Content-Type': recordingBlob.type
                    }
                }
            );

            if (currentChat.current === target) {
                // Prevent an older polling response
                // from overwriting the new message.
                messageRevision.current++;

                // Display the confirmed voice note immediately.
                if (saved?.id && !currentQuery.current) {
                    setMessages(old =>
                        old.some(m => m.id === saved.id)
                            ? old
                            : [...old, saved]
                    );
                }

                setAudio(old =>
                    old === recordingBlob ? null : old
                );
            }
        }, 'message');
    } finally {
        sendLock.current = false;
    }
};


const changeDraft=e=>{clearInline('message');setText(e.target.value);if(id&&Date.now()-typingAt.current>=2000){typingAt.current=Date.now();ac(base+'/typing','post',{}).catch(()=>{});}};
const [opening,setOpening]=useState(!advisor);const [directoryLoading,setDirectoryLoading]=useState(advisor);const initialConversation=useRef(null);
const list=async()=>{const items=await ac('/conversations');setRows(items);if(!advisor)setId(current=>items.some(c=>c.id===current)?current:(items[0]?.id||''));};useEffect(()=>{if(advisor){list().catch(e=>setError(e.message)).finally(()=>setDirectoryLoading(false));}else{let active=true;setOpening(true);if(!initialConversation.current){initialConversation.current=(async()=>{let items=await ac('/conversations');if(!items.length){await ac('/conversations','post',{});items=await ac('/conversations');}return items;})();}initialConversation.current.then(items=>{if(active){setRows(items);setId(items[0]?.id||'');if(!items.length)setError('No assigned advisor conversation is available.');}}).catch(e=>{if(active)setError(e.response?.data?.error?.message||e.message);}).finally(()=>{if(active)setOpening(false);});return()=>{active=false;};}if(advisor)ac('/office-hours').then(o=>{if(o){setHours(o.windows.map(({day,start,end})=>({day,start,end})));setDuration(o.duration)}}).catch(e=>setError(e.message));},[advisor]);
useEffect(()=>{setMessages([]);setMessageResult(null);setTasks([]);setAppointments([]);setSlots([]);setReply(null);setAudio(null);setInlineErrors({})},[id]);
useEffect(()=>{if(!id||query!==debouncedQuery)return;let active=true;let running=false;const refresh=async()=>{if(running)return;running=true;const revision=messageRevision.current;try{const [m,t,a,ty]=await Promise.all([ac(base+'/messages'+(query?'?q='+encodeURIComponent(query):'')),ac(base+'/tasks'),ac(base+'/appointments'),ac(base+'/typing')]);if(!active)return;if(revision===messageRevision.current){setMessages(m);setMessageResult({id,query,failed:false});}setTasks(t);setAppointments(a);setTyping(ty);const unread=m.filter(x=>!x.readAt && (advisor ? x.senderId!==rowsRef.current.find(c=>c.id===id)?.advisorId : x.senderId===rowsRef.current.find(c=>c.id===id)?.advisorId)).map(x=>x.id).slice(0,50);if(unread.length&&tab==='Messages'&&!query&&document.visibilityState==='visible')await ac(base+'/receipts','post',{ids:unread,read:true});await list();}catch(e){if(active){setMessageResult({id,query,failed:true});setError(e.response?.data?.error?.message||e.message);if([401,403,404].includes(e.response?.status)){setMessages([]);setTasks([]);setAppointments([]);setId('')}}}finally{running=false}};refresh();const t=setInterval(refresh,2000);return()=>{active=false;clearInterval(t)}},[id,query,debouncedQuery,tab]);
useEffect(()=>()=>{clearTimeout(timer.current);if(recorder.current?.state==='recording')recorder.current.stop();stream.current?.getTracks().forEach(t=>t.stop())},[]);
const start=()=>run(async()=>{const mime=['audio/webm','audio/ogg'].find(x=>MediaRecorder.isTypeSupported(x));if(!mime)throw Error('Recording unsupported in this browser');stream.current=await navigator.mediaDevices.getUserMedia({audio:true});const r=new MediaRecorder(stream.current,{mimeType:mime});recorder.current=r;const chunks=[];r.ondataavailable=e=>chunks.push(e.data);r.onstop=()=>{clearTimeout(timer.current);stream.current?.getTracks().forEach(t=>t.stop());setRecording(false);setAudio(new Blob(chunks,{type:mime}))};r.start();setRecording(true);timer.current=setTimeout(()=>{if(r.state==='recording')r.stop()},60000)},'message');
const [preview,setPreview]=useState('');useEffect(()=>{if(!audio){setPreview('');return}const u=URL.createObjectURL(audio);setPreview(u);return()=>URL.revokeObjectURL(u)},[audio]);
if(!advisor) return <main className="ac-student">
<AdvisorPageHeader variant="advisor" eyebrow="ADVISING STUDENT PORTAL" title="Advising Connect" description="Chat with your advisor, book appointments and track follow-up tasks." />
{error&&<p role="alert" className="text-destructive">{error}</p>}
<div className="ac-grid">
<section className="ac-panel ac-chat"><header className="ac-chat-head"><span className="ac-avatar">{selected?.peerName?.split(' ').slice(0,2).map(n=>n[0]).join('')||'A'}</span><div><h2>{selected?.peerName||'My advisor'}</h2><p>Academic Advisor</p></div><LockKeyhole size={18} aria-label="Private conversation"/></header>
<div className="ac-search"><Search size={17}/><Input disabled={!id} aria-label="Search messages" placeholder="Search messages" value={query} onChange={e=>setQuery(e.target.value)}/></div>
<div className="ac-thread" aria-label="Messages">{opening||messageLoading?<ChatLoading/>:(!id||messageStatus)&&<p className="ac-muted" role="status">{!id?'Advisor conversation unavailable.':messageStatus}</p>}{!opening&&!messageLoading&&visibleMessages.map(m=>{const mine=m.senderId!==selected?.advisorId;return <article key={m.id} className={'ac-message '+(mine?'ac-mine':'ac-theirs')}><div className="ac-bubble">{m.replyTo&&<blockquote>{messages.find(x=>x.id===m.replyTo)?.text||'Reply to message'}</blockquote>}{m.kind==='voice'?<Voice path={base+'/voice/'+m.id}/>:<p className="whitespace-pre-wrap break-words">{m.text}</p>}</div><div className="ac-meta">{stamp(m.createdAt)} {mine&&(m.readAt?' · Read':m.deliveredAt?' · Delivered':' · Sent')} <Button variant="ghost" size="sm" onClick={()=>setReply(m.id)}>Reply</Button></div></article>})}</div>
{typing&&<p className="ac-muted">Your advisor is typing…</p>}{reply&&<div className="ac-reply">Replying to: {messages.find(m=>m.id===reply)?.text||'Voice note'} <Button variant="ghost" onClick={()=>setReply(null)}>Cancel</Button></div>}

<InlineError message={inlineErrors.message}/>{recording ? (<LiveVoiceRecording stream={stream.current} onStop={()=>{if(recorder.current?.state==='recording')recorder.current.stop()}}/>) : preview ? (<div className="ac-preview"><audio controls src={preview}/><Button data-variant="default" disabled={!id||busy} onClick={sendVoice}><Send size={18} /></Button><Button data-variant="outline" variant="outline" disabled={busy} onClick={()=>{setAudio(null);clearInline('message')}}><Trash2 size={18} /></Button></div>) : !audio ? (<form className="ac-compose" onSubmit={sendText}><Button data-variant="outline" type="button" variant="outline" aria-label="Record voice note" disabled={!id||busy} onClick={start}><Mic size={18}/></Button><Input disabled={!id} aria-label="Message" aria-invalid={Boolean(inlineErrors.message)} placeholder="Type a message…" value={text} onChange={changeDraft}/><Button type="submit" data-variant="default" aria-label="Send message" disabled={!id||sending||!text.trim()}><Send size={18}/></Button></form>) : null}</section>
<aside className="ac-side"><section className="ac-panel ac-tools"><h2><CalendarDays size={20}/> {reschedule?'Reschedule appointment':'Book an appointment'}</h2><label>Academic term<select value={term} onChange={e=>{(clearInline('appointment'),setTerm(e.target.value));setSlots([])}}><option value="">{termStatus==='loading'?'Loading terms…':'Select term'}</option>{terms.map(t=><option key={t._id} value={t._id}>{t.season} {t.academicYear}</option>)}</select></label><label>Date (Cairo)<Input type="date" value={date} onChange={e=>{(clearInline('appointment'),setDate(e.target.value));setSlots([])}}/></label><Button data-variant="default" disabled={!id||busy||!term||!date} onClick={()=>run(async()=>setSlots(await ac(base+'/options?termId='+encodeURIComponent(term)+'&date='+date)),'appointment')}>Find available times</Button><InlineError message={inlineErrors.appointment}/><div className="ac-slots">{slots.map(s=><Button data-variant="outline" key={s.start} disabled={!id||busy} variant="outline" onClick={()=>run(async()=>{const booking={termId:term,date,start:s.start};if(reschedule)await ac(base+'/appointments/'+reschedule+'/action','post',{action:'reschedule',booking});else await ac(base+'/appointments','post',booking);setReschedule(null);setSlots([])},'appointment')}>{new Date(s.start).toLocaleTimeString('en-GB',{timeZone:'Africa/Cairo',hour:'2-digit',minute:'2-digit'})}</Button>)}</div>{slots.length>0&&<p className="ac-muted">Available times checked against your academic schedule. Select a time to request it.</p>}{reschedule&&<Button data-variant="outline" variant="outline" onClick={()=>{setReschedule(null);setSlots([])}}>Cancel rescheduling</Button>}<Button data-variant="outline" variant="outline" disabled={!id||busy} onClick={()=>run(()=>ac(base+'/calendar-sync','post',{}))}>Sync Google Calendar</Button>{(opening||Boolean(id&&!messageResult))?<SkeletonRows count={2} label="Loading appointments"/>:<details open><summary>My appointments ({appointments.length})</summary>{appointments.map(a=><article className="ac-item" key={a._id}><strong>{stamp(a.start)}</strong><p>{a.status}</p>{['pending','confirmed'].includes(a.status)&&<div className="ac-actions"><Button data-variant="outline" variant="outline" disabled={!id||busy} onClick={()=>run(()=>ac(base+'/appointments/'+a._id+'/action','post',{action:'cancel'}))}>Cancel</Button><Button data-variant="outline" variant="outline" onClick={()=>{setReschedule(a._id);setTerm(a.termId);setSlots([])}}>Reschedule</Button></div>}<details><summary>History</summary>{a.history.map((h,i)=><p key={i}>{h.status} · {stamp(h.at)}</p>)}</details></article>)}</details>}</section>
<section className="ac-panel ac-tools"><h2><ListChecks size={20}/> My follow-up tasks</h2>{(opening||Boolean(id&&!messageResult))?<SkeletonRows count={2} label="Loading tasks"/>:<><p className="ac-muted">{tasks.filter(t=>t.completedAt).length} of {tasks.length} completed</p>{tasks.length===0&&<p className="ac-muted">No follow-up tasks yet.</p>}{tasks.map(t=><article className="ac-item" key={t._id}><strong className={t.completedAt?'line-through':''}>{t.description}</strong><p className="ac-muted">Due {stamp(t.deadline)}</p>{t.completedAt?<span className="ac-complete">Completed</span>:<Button data-variant="outline" variant="outline" disabled={!id||busy} onClick={()=>run(()=>ac(base+'/tasks/'+t._id+'/complete','post',{}))}>Mark complete</Button>}</article>)}</>}</section></aside></div></main>;
return <main className="p-6 space-y-4"><AdvisorPageHeader title="Advising Connect" description="Communicate with your advisees, manage appointments and track follow-up tasks." />{error&&<p role="alert" className="text-destructive">{error}</p>}<div className="grid gap-4 md:grid-cols-[240px_1fr]"><aside className="space-y-2 border rounded-xl p-3">{!advisor&&<Button disabled={busy} onClick={()=>run(async()=>{const c=await ac('/conversations','post',{});await list();setId(c.id)})}>Contact my advisor</Button>}{directoryLoading&&<SkeletonRows count={3} label="Loading conversations"/>}{rows.map(c=><Button key={c.id} variant={id===c.id?'default':'outline'} className="w-full justify-start" disabled={recording} onClick={()=>setId(c.id)}>{c.peerName||'Conversation'} {c.unreadCount||''} {c.pinned?'★':''} {c.awaitingResponse?'•':''}</Button>)}{advisor&&<Button variant="outline" onClick={()=>setTab('Office hours')}>Office hours</Button>}</aside><section className="border rounded-xl p-4 space-y-4">{id&&<nav className="flex flex-wrap gap-2">{['Messages','Appointments','Tasks'].map(t=><Button key={t} variant={tab===t?'default':'outline'} onClick={()=>setTab(t)}>{t}</Button>)}{advisor&&<Button variant="outline" onClick={()=>run(async()=>{await ac(base+'/pin','patch',{pinned:!rows.find(c=>c.id===id)?.pinned});await list()})}>Toggle pin</Button>}</nav>}{tab==='Office hours'&&advisor?<div className="space-y-3"><h2>Weekly office hours (Cairo)</h2><label>Duration in minutes<Input type="number" value={duration} onChange={e=>setDuration(+e.target.value)}/></label>{hours.map((w,i)=><div key={i} className="flex gap-2"><select aria-label="Weekday" value={w.day} onChange={e=>setHours(h=>h.map((x,j)=>j===i?{...x,day:+e.target.value}:x))}>{['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map((d,j)=><option key={d} value={j+1}>{d}</option>)}</select>{['start','end'].map(k=><Input key={k} aria-label={k} type="time" value={w[k]} onChange={e=>setHours(h=>h.map((x,j)=>j===i?{...x,[k]:e.target.value}:x))}/>)}<Button onClick={()=>setHours(h=>h.filter((_,j)=>j!==i))}>Remove</Button></div>)}<Button onClick={()=>setHours(h=>[...h,{day:1,start:'09:00',end:'12:00'}])}>Add window</Button> <Button disabled={busy} onClick={()=>run(()=>ac('/office-hours','put',{windows:hours,duration}))}>Save hours</Button></div>:!id?(directoryLoading?<SkeletonRows count={3} label="Loading conversations"/>:<p>Select a conversation.</p>):tab==='Messages'?<><Input placeholder="Search messages" aria-label="Search messages" value={query} onChange={e=>setQuery(e.target.value)}/><div className="space-y-2 max-h-[440px] overflow-auto">{messageLoading?<ChatLoading/>:messageStatus&&<p role="status" className="text-muted-foreground">{messageStatus}</p>}{!messageLoading&&visibleMessages.map(m=><article key={m.id} className="border rounded-lg p-3"><small>{m.senderId===rows.find(c=>c.id===id)?.advisorId?"Advisor":"Student"} · {stamp(m.createdAt)} · {m.readAt?'Read':m.deliveredAt?'Delivered':'Sent'}</small>{m.replyTo&&<p className="text-muted-foreground text-xs">Reply to {messages.find(x=>x.id===m.replyTo)?.text||'message'}</p>}{m.kind==='voice'?<Voice path={base+'/voice/'+m.id}/>:<p className="whitespace-pre-wrap break-words">{m.text}</p>}<Button variant="ghost" size="sm" onClick={()=>setReply(m.id)}>Reply</Button></article>)}</div>{typing&&<small>Typing…</small>}{reply&&<Button variant="ghost" onClick={()=>setReply(null)}>Cancel reply</Button>}<InlineError message={inlineErrors.message}/><form className="flex gap-2" onSubmit={sendText}><Input aria-label="Message" aria-invalid={Boolean(inlineErrors.message)} value={text} onChange={changeDraft}/><Button type="submit" disabled={!id||sending||!text.trim()}>Send</Button></form>{recording ? (<LiveVoiceRecording stream={stream.current} onStop={()=>{if(recorder.current?.state==='recording')recorder.current.stop()}}/>) : !audio && (<Button type="button" disabled={busy} variant="outline" onClick={start}><Mic size={16}/>Record voice note</Button>)}{preview&&<div><audio controls src={preview}/><Button disabled={busy} onClick={sendVoice}>Send recording</Button> <Button variant="outline" onClick={()=>{setAudio(null);clearInline('message')}}>Discard</Button></div>}</>:tab==='Appointments'?<><InlineError message={inlineErrors.appointment}/><label>Academic term ID<Input value={term} onChange={e=>(clearInline('appointment'),setTerm(e.target.value))}/></label><label>Date (Cairo)<Input type="date" value={date} onChange={e=>(clearInline('appointment'),setDate(e.target.value))}/></label><Button disabled={busy} onClick={()=>run(async()=>setSlots(await ac(base+'/options?termId='+encodeURIComponent(term)+'&date='+date)),'appointment')}>Find available times</Button>{slots.map(s=><Button key={s.start} disabled={busy||(!reschedule&&advisor)} variant="outline" onClick={()=>run(async()=>{const booking={termId:term,date,start:s.start};if(reschedule)await ac(base+'/appointments/'+reschedule+'/action','post',{action:'reschedule',booking});else await ac(base+'/appointments','post',booking);setReschedule(null);setSlots([])},'appointment')}>{stamp(s.start)}</Button>)}{appointments.map(a=><article key={a._id} className="border rounded-lg p-3"><p>{stamp(a.start)} · {a.status}</p>{(advisor&&a.status==='pending'?['confirm','decline','cancel']:['pending','confirmed'].includes(a.status)?['cancel']:[]).map(action=><Button key={action} disabled={busy} variant="outline" onClick={()=>run(()=>ac(base+'/appointments/'+a._id+'/action','post',{action}))}>{action}</Button>)}{['pending','confirmed'].includes(a.status)&&<Button variant="outline" onClick={()=>{setReschedule(a._id);setTerm(a.termId);setSlots([])}}>Reschedule</Button>}<details><summary>History</summary>{a.history.map((h,i)=><p key={i}>{h.status} · {stamp(h.at)}</p>)}</details></article>)}{!advisor&&<Button disabled={busy} onClick={()=>run(()=>ac(base+'/calendar-sync','post',{}))}>Sync Google Calendar</Button>}</>:<>{advisor&&<form className="space-y-2" onSubmit={e=>{e.preventDefault();run(async()=>{await ac(base+'/tasks','post',{description,deadline:new Date(deadline).toISOString()});setDescription('')},'task')}}><InlineError message={inlineErrors.task}/><Input aria-label="Task description" placeholder="Follow-up task" value={description} onChange={e=>(clearInline('task'),setDescription(e.target.value))}/><Input aria-label="Deadline" type="datetime-local" value={deadline} onChange={e=>(clearInline('task'),setDeadline(e.target.value))}/><Button disabled={busy}>Assign task</Button></form>}{tasks.map(t=><article key={t._id} className="border rounded-lg p-3"><p>{t.description}</p><small>{stamp(t.deadline)} · {t.completedAt?'Completed':'Pending'}</small>{!advisor&&!t.completedAt&&<Button disabled={busy} onClick={()=>run(()=>ac(base+'/tasks/'+t._id+'/complete','post',{}))}>Mark complete</Button>}</article>)}</>}</section></div></main>}
