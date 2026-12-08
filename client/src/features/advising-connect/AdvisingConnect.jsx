import {Tooltip,TooltipTrigger,TooltipContent,TooltipProvider} from '../../components/ui/tooltip.jsx';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {toast} from 'sonner';
import {Link} from 'react-router-dom';
import {ac,voiceBlob} from '../../api/advisingConnect.js';

import { useAcademicTerms } from '../student-scheduling/useAcademicTerms.js';
import './AdvisingConnect.css';
import {SkeletonLine} from '../../components/shared/ApprovedSkeletons.jsx';
import AdvisorPageHeader from '../../components/advising/AdvisorPageHeader.jsx';
import {Button} from '../../components/ui/button';
import {Input} from '../../components/ui/input';
import ActionDialog from '../../components/shared/ActionDialog.jsx';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '../../components/ui/alert-dialog.jsx';
import '../../pages/student-group-assignment.css';

import {
    MessagesSquare,
    CalendarDays,
    ListChecks,
    Mic,
    Send,
    Search,
    LockKeyhole, ShieldCheck,
    Play,
    Pause,
    Trash2, Pencil, Check, CheckCheck, Reply, Pin, X, Plus, MailCheck, ChevronLeft, ChevronRight, History, Clock, Info, CalendarClock
} from 'lucide-react';
import {parseDeadline, localDeadline} from './taskDeadline.js';
const TASK_REFERENCES = {
    SCHEDULE: {label:'Review schedule',path:'/student/schedule'},
    PREFERENCES: {label:'Course preferences',path:'/student/scheduling-preferences'},
    GRADUATION_PLAN: {label:'Graduation plan',path:'/student/graduation-plan'},
    EXTRA_HOURS: {label:'Extra credit hours',path:'/student/extra-hours'},
    EXIT_EXAMS: {label:'Exit exam requests',path:'/student/exit-exams'},
};
function TaskReference({task,advisor=false}) {
    const reference=Object.hasOwn(TASK_REFERENCES,task.academicReference)?TASK_REFERENCES[task.academicReference]:null;
    if(!reference)return null;
    return advisor?<p className="ac-muted">Academic reference: {reference.label}</p>:<Link className="text-sm underline" to={reference.path}>{reference.label} ↗</Link>;
}

function TaskDeadlinePicker({value,onChange,disabled,validationError}) {
    const [phrase,setPhrase]=useState(''),[manual,setManual]=useState(false);
    const parsed=parseDeadline(phrase);
    const change=text=>{setPhrase(text);onChange(parseDeadline(text).value||'')};
    const [date='',time='']=value.split('T');
    return <div className="ac-natural-deadline">
        <div className="ac-natural-row"><CalendarDays size={17}/>{manual?<div className="ac-natural-manual"><Input type="date" aria-label="Deadline date" aria-invalid={Boolean(validationError)} min={localDeadline(new Date()).slice(0,10)} value={date} disabled={disabled} onChange={e=>onChange(e.target.value+'T'+(time||'18:00'))}/><Input aria-label="Deadline time" aria-invalid={Boolean(validationError)} placeholder="HH:mm" maxLength={5} value={time} disabled={disabled} onChange={e=>onChange(date+'T'+e.target.value)}/></div>:<Input aria-label="Deadline" aria-invalid={Boolean(validationError)} placeholder="e.g. Tomorrow at 5 PM" value={phrase} disabled={disabled} onChange={e=>change(e.target.value)}/>}<Button type="submit" data-variant="default" disabled={disabled}>Assign task</Button></div>
        <div className="ac-natural-feedback"><span role="status">{validationError?null:validTaskDeadline(value)?<><Check size={14}/>{new Date(value).toLocaleString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true})} · local time</>:manual?'Choose a future date and time.':phrase?parsed.error:'Try “tomorrow at 5 PM” or “in 3 days”.'}</span><button type="button" disabled={disabled} onClick={()=>{if(manual){setPhrase('');onChange('')}setManual(!manual)}}>{manual?'Type deadline':'Choose date'}</button></div>
        <InlineError message={validationError ? (!manual && phrase.trim() && parsed.error ? parsed.error : validationError) : ""}/>
    </div>;
}
function ChatPrivacy(){return <span className="ac-header-privacy"></span>}
const validTaskDeadline = value => /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(value) && Number.isFinite(Date.parse(value)) && Date.parse(value)>Date.now();

const stamp=d=>new Date(d).toLocaleString('en-GB',{timeZone:'Africa/Cairo'});


const chatDay = d => new Date(d).toLocaleDateString('en-GB', {timeZone:'Africa/Cairo', day:'numeric', month:'long', year:'numeric'});
const chatTime = d => new Date(d).toLocaleTimeString('en-GB', {timeZone:'Africa/Cairo', hour:'numeric', minute:'2-digit', hour12:true});

function ChatMessages({items, messages, selected, advisor, base, onReply}) {
    return items.map((m, i) => {
        const mine = advisor ? m.senderId === selected?.advisorId : m.senderId !== selected?.advisorId;
        const status = m.readAt ? 'Read' : m.deliveredAt ? 'Delivered' : 'Sent';
        const Receipt = status === 'Sent' ? Check : CheckCheck;
        const sender = mine ? 'You' : selected?.peerName || (advisor ? 'Student' : 'Academic Advisor');
        return <div key={m.id} className="ac-message-group">
            {(i === 0 || chatDay(items[i-1].createdAt) !== chatDay(m.createdAt)) && <div className="ac-date-divider"><span>{chatDay(m.createdAt)}</span></div>}
            <article className={'ac-message '+(mine?'ac-mine':'ac-theirs')}>
                <span className="ac-sender">{sender}</span>
                <div className="ac-message-row">
                    <button type="button" className="ac-reply-icon" title="Reply to message" aria-label="Reply to message" onClick={()=>onReply(m.id)}><Reply size={16}/></button>
                    <div className="ac-bubble">
                        {m.replyTo && <blockquote>{messages.find(x=>x.id===m.replyTo)?.text || 'Reply to message'}</blockquote>}
                        {m.kind==='voice' ? <Voice path={base+'/voice/'+m.id}/> : <p className="whitespace-pre-wrap break-words">{m.text}</p>}
                        <div className="ac-message-footer"><time dateTime={m.createdAt}>{chatTime(m.createdAt)}</time>{mine && <span className={'ac-receipt ac-receipt-'+status.toLowerCase()} title={status} aria-label={status}><Receipt size={15} aria-hidden="true"/><span>{status}</span></span>}</div>
                    </div>
                </div>
            </article>
        </div>;
    });
}
function ReplyPreview({reply,messages,selected,advisor,onCancel}) {
    const message=messages.find(m=>m.id===reply);
    const mine=message && (advisor ? message.senderId===selected?.advisorId : message.senderId!==selected?.advisorId);
    return <div className="ac-reply flex items-center gap-3"><Reply size={17}/><div className="min-w-0 flex-1"><strong className="block text-sm">Replying to {message ? (mine ? 'yourself' : selected?.peerName || 'conversation partner') : 'message'}</strong><p className="truncate text-sm">{message?.kind==='voice'?'Voice note':message?.text||'Original message unavailable'}</p></div><Button type="button" variant="ghost" size="icon-sm" aria-label="Cancel reply" onClick={onCancel}><X size={16}/></Button></div>;
}

function ChatTyping({name}) {
    return <div className="ac-typing" role="status"><span className="ac-typing-dots" aria-hidden="true"><i/><i/><i/></span><span>{name || 'Your conversation partner'} is typing…</span></div>;
}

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

function ConversationEmpty({advisor, name}) {
    return <div className="ac-conversation-empty" role="status">
        <div className="ac-conversation-symbol" aria-hidden="true">
            <MessagesSquare size={34} strokeWidth={1.5}/>
        </div>
        <h3>Start the conversation</h3>
        <p>{advisor
            ? `Send ${name || 'your advisee'} a message to check in or offer academic guidance.`
            : `Reach out to ${name || 'your advisor'} about courses, schedules or academic concerns.`}</p>
        <span className="ac-conversation-privacy"><LockKeyhole size={13}/> Private advising conversation</span>
        <span className="ac-conversation-hint">Type a message or record a voice note below.</span>
    </div>;
}

const OFFICE_DAYS = [[6,'Sat'],[7,'Sun'],[1,'Mon'],[2,'Tue'],[3,'Wed'],[4,'Thu'],[5,'Fri']];
function OfficeHoursBuilder({hours:initialHours,duration:initialDuration,busy,onSave,onClose,error}) {
 const [hours,setHours]=useState(initialHours),[duration,setDuration]=useState(initialDuration);
 const [days,setDays]=useState([]),[start,setStart]=useState('09:00'),[end,setEnd]=useState('12:00'),[validation,setValidation]=useState('');
 const [editing,setEditing]=useState(null);
 const [pendingRemoval,setPendingRemoval]=useState(null);
 const [dialogContainer]=useState(()=>document.querySelector('.guc-app-layout'));
 const clock=/^([01]\d|2[0-3]):[0-5]\d$/;
 const groups=Object.values(hours.reduce((out,w)=>{const key=w.start+'–'+w.end;(out[key]??={start:w.start,end:w.end,days:[]}).days.push(w.day);return out;},{}));
 const matches=(w,g)=>g&&w.start===g.start&&w.end===g.end&&g.days.includes(w.day);
 const resetEdit=()=>{setEditing(null);setDays([]);setStart('09:00');setEnd('12:00');setValidation('');};
 const beginEdit=g=>{setEditing(g);setDays([...g.days]);setStart(g.start);setEnd(g.end);setValidation('');};
 const buildAvailability=()=>{
  if(!days.length){setValidation('Select at least one day.');return null;}
  if(!clock.test(start)||!clock.test(end)||start>=end){setValidation('Enter a valid start and end time (HH:mm).');return null;}
  const next=days.map(day=>({day,start,end}));
  const remaining=editing?hours.filter(w=>!matches(w,editing)):hours;
  if(remaining.length+next.length>30){setValidation('A maximum of 30 weekly intervals is allowed.');return null;}
  if(next.some(w=>remaining.some(x=>x.day===w.day&&x.start<w.end&&w.start<x.end))){setValidation('These hours overlap existing availability.');return null;}
  return [...remaining,...next];
 };
 const save=()=>{
  if(busy||pendingRemoval)return;
  if(!Number.isInteger(duration)||duration<10||duration>120)return setValidation('Appointment length must be 10–120 minutes.');
  const next=editing||days.length?buildAvailability():hours;
  if(!next)return;
  setValidation('');
  onSave(next,duration);
 };
 return <><ActionDialog open portalContainer={dialogContainer} onClose={()=>{if(!pendingRemoval)onClose()}} busy={busy} title="Office hours" description="Build your recurring weekly availability." icon={CalendarDays} footer={<><Button type="button" className="action-dialog-cancel" disabled={busy} onClick={onClose}>Cancel</Button><Button type="button" className="action-dialog-submit" disabled={busy} onClick={save}>{busy?'Saving…':'Save office hours'}</Button></>}>
 <div className="ac-office-builder"> <div className="ac-office-duration"><strong>Time per student</strong><Input aria-label="Appointment length in minutes" type="number" min={10} max={120} value={duration} disabled={busy} onChange={e=>{setDuration(+e.target.value);setValidation('')}}/><span>min</span></div>
 <div className="ac-office-heading"><strong>{editing?'Edit availability':'Choose available days'}</strong><small>Cairo time</small></div><div className="ac-office-pills">{OFFICE_DAYS.map(([day,name])=><Button key={day} type="button" variant="outline" aria-pressed={days.includes(day)} disabled={busy} onClick={()=>{setDays(old=>old.includes(day)?old.filter(d=>d!==day):[...old,day]);setValidation('')}}>{name}</Button>)}</div>
 <div className="ac-office-builder-range" style={{gridTemplateColumns:"repeat(2, minmax(0, 1fr))"}}><label>From<Input aria-label="Start time" placeholder="HH:mm" value={start} disabled={busy} onChange={e=>{setStart(e.target.value);setValidation('')}}/></label><label>Until<Input aria-label="End time" placeholder="HH:mm" value={end} disabled={busy} onChange={e=>{setEnd(e.target.value);setValidation('')}}/></label></div>
 {editing&&<Button type="button" variant="ghost" disabled={busy} onClick={resetEdit}>Cancel edit</Button>}
 {validation&&<p role="alert" className="ac-office-error text-destructive">{validation}</p>}{error&&<p role="alert" className="ac-office-error text-destructive">{error}</p>}
 <div className="ac-office-heading ac-office-summary"><strong>Your weekly availability</strong><small>{new Set(hours.map(w=>w.day)).size} available days</small></div>
 {!groups.length?<div className="ac-timeline-empty"><CalendarDays size={26}/><strong>No office hours configured</strong><p>Select your days and hours above.</p></div>:groups.map(g=><div className="ac-office-pattern" key={g.start+'–'+g.end}><div><strong>{g.start} – {g.end}</strong><small>{OFFICE_DAYS.filter(([d])=>g.days.includes(d)).map(([,n])=>n).join(' · ')}</small></div><div className="flex items-center gap-1"><Button type="button" variant="ghost" size="icon-sm" disabled={busy||Boolean(editing)||days.length>0} aria-label={'Edit '+g.start+' to '+g.end} onClick={()=>beginEdit(g)}><Pencil size={16}/></Button><Button type="button" variant="ghost" size="icon-sm" disabled={busy||Boolean(editing)} aria-label={'Remove '+g.start+' to '+g.end} onClick={()=>setPendingRemoval(g)}><Trash2 size={16}/></Button></div></div>)}
 </div>
 <AlertDialog open={Boolean(pendingRemoval)} onOpenChange={open=>{if(!open&&!busy)setPendingRemoval(null)}}>
  <AlertDialogContent className="ga-confirm-dialog" portalContainer={dialogContainer}>
   <AlertDialogHeader>
    <AlertDialogTitle>Remove these office hours?</AlertDialogTitle>
    <AlertDialogDescription>{pendingRemoval&&<>Remove availability for {OFFICE_DAYS.filter(([d])=>pendingRemoval.days.includes(d)).map(([,n])=>n).join(', ')} from {pendingRemoval.start} to {pendingRemoval.end}? Changes take effect when you save office hours.</>}</AlertDialogDescription>
   </AlertDialogHeader>
   <AlertDialogFooter>
    <AlertDialogCancel disabled={busy}>Keep hours</AlertDialogCancel>
    <AlertDialogAction disabled={busy} onClick={()=>{if(!pendingRemoval)return;setHours(old=>old.filter(w=>w.start!==pendingRemoval.start||w.end!==pendingRemoval.end||!pendingRemoval.days.includes(w.day)));setValidation('');setPendingRemoval(null);toast.success('Availability removed',{description:'Your changes have not been saved yet.'})}}>Remove hours</AlertDialogAction>
   </AlertDialogFooter>
  </AlertDialogContent>
 </AlertDialog></ActionDialog></>;
}

function appointmentDate(value, weekday=false) {
    const date=new Date(value);
    if(!value||!Number.isFinite(+date))return 'Time unavailable';
    const day=date.toLocaleDateString('en-GB',{timeZone:'Africa/Cairo',...(weekday?{weekday:'long'}:{day:'numeric',month:'short',year:'numeric'})});
    return `${day} · ${date.toLocaleTimeString('en-US',{timeZone:'Africa/Cairo',hour:'numeric',minute:'2-digit',hour12:true})}`;
}
function AppointmentHistory({appointment}) {
    const [open,setOpen]=useState(false);
    const rows=Array.isArray(appointment.history)?appointment.history:[];
    if(!rows.length)return null;
    const labels={pending:'Appointment requested',confirmed:'Appointment confirmed',declined:'Appointment declined',cancelled:'Appointment cancelled'};
    return <div className="flex flex-col items-start gap-1">
        <button type="button" className="ac-muted inline-flex items-center gap-1 text-xs cursor-pointer" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><History size={14}/><span>Appointment history</span></button>
        {open&&<ol className="flex flex-col gap-2 border-l pl-3 my-1">{rows.map((h,i)=>{
            const previous=rows[i-1];
            const changed=previous&&(+new Date(previous.start)!==+new Date(h.start)||+new Date(previous.end)!==+new Date(h.end));
            const label=h.status==='pending'&&changed?'Appointment rescheduled':h.status==='pending'&&i>0?'Appointment awaiting confirmation':labels[h.status]||'Appointment updated';
            return <li key={i} className="text-sm"><strong>{label}</strong><div className="ac-muted text-xs">{appointmentDate(h.at)}</div>{h.start&&<div className="ac-muted text-xs">Appointment: {appointmentDate(h.start)}</div>}</li>;
        })}</ol>}
    </div>;
}

function StatusBadge({status}) {const tone=['confirmed','completed'].includes(status)?['--guc-success-bg','--guc-success']:['cancelled','declined','overdue'].includes(status)?['--ui-error-surface','--ui-error-text']:['--guc-warning-bg','--guc-warning'];return <span className="ac-appointment-status shrink-0" style={{background:['confirmed','completed'].includes(status)?'color-mix(in srgb, var(--directory-espresso-mint) 30%, var(--directory-espresso-row-odd))':`var(${tone[0]})`,color:['confirmed','completed'].includes(status)?'var(--sonner-success)':`var(${tone[1]})`,textTransform:'capitalize'}}>{status}</span>;}
function AppointmentIcon({label,onClick,children,disabled}) {return <TooltipProvider><Tooltip><TooltipTrigger render={<button type="button" className="ac-muted inline-flex items-center p-2" aria-label={label} disabled={disabled} onClick={onClick}/>}>{children}</TooltipTrigger><TooltipContent className="mc-disabled-course-tooltip">{label}</TooltipContent></Tooltip></TooltipProvider>;}
function AppointmentOption({slot,busy,selected,onSelect}){
 if(slot.available!==true)return <TooltipProvider><Tooltip><TooltipTrigger render={<button type="button" aria-disabled="true" aria-label={`${chatTime(slot.start)}: ${(slot.reasons||[]).join(' ')}`} className="w-full rounded-md border px-2 py-2 opacity-50 cursor-not-allowed"/>}>{chatTime(slot.start)}</TooltipTrigger><TooltipContent side="top" align="start" sideOffset={6} className="mc-disabled-course-tooltip"><div className="mc-disabled-tooltip-body"><div className="mc-disabled-tooltip-heading"><Info/><strong>Appointment unavailable</strong></div>{(slot.reasons?.length?slot.reasons:['Unavailable']).map((reason,i)=><p key={i}>{reason}</p>)}</div></TooltipContent></Tooltip></TooltipProvider>;
 return <Button type="button" variant="outline" data-variant="outline" aria-pressed={selected} disabled={busy} onClick={onSelect}>{chatTime(slot.start)}</Button>;
}
function AdvisingRowsSkeleton({kind='tasks',count=3}) {
 const directory=kind==='conversations', appointment=kind==='appointments';
 return <div role="status" aria-busy="true" aria-label={`Loading ${kind}`} className="grid gap-3 w-full">{Array.from({length:count},(_,i)=><div key={i} className="flex items-start gap-3 py-2"><SkeletonLine width={appointment?48:directory?40:20} height={appointment?56:directory?40:20} style={{borderRadius:appointment?12:999,flexShrink:0}}/><div className="flex-1 min-w-0 space-y-2"><SkeletonLine width="55%" height={15}/><SkeletonLine width="40%" height={12}/>{appointment&&<SkeletonLine width="65%" height={28}/>}</div>{!directory&&<SkeletonLine width={64} height={22} style={{borderRadius:999}}/>}</div>)}</div>;
}
function AppointmentNavigatorSkeleton(){return <div className="grid gap-2" role="status" aria-busy="true" aria-label="Checking available appointments"><div className="flex justify-center"><SkeletonLine width="40%" height={16}/></div><div className="grid grid-cols-7 gap-1">{Array.from({length:7},(_,i)=><div key={i} className="min-w-0"><SkeletonLine height={48}/></div>)}</div><div className="grid grid-cols-3 gap-2">{Array.from({length:6},(_,i)=><div key={i}><SkeletonLine height={32}/></div>)}</div></div>;}
function AppointmentNavigator({availability,today,busy,chosen,onSelect,onClear,onRefresh,compact=false}){
 const [week,setWeek]=useState(0),[selectedDay,setDayIndex]=useState(null),[page,setPage]=useState(0);
 const dates=Array.from({length:7},(_,i)=>{const d=new Date(today+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+week*7+i);return d;});
 const firstAvailable=dates.findIndex(d=>availability.groups.some(g=>g.day===d.toISOString().slice(0,10)&&g.slots.some(x=>x.available===true)));
 const dayIndex=selectedDay??Math.max(0,firstAvailable);
 const day=dates[dayIndex].toISOString().slice(0,10);
 const group=availability.groups.find(g=>g.day===day);
 const slots=group?.slots||[], pageSize=9, pages=Math.max(1,Math.ceil(slots.length/pageSize)), current=Math.min(page,pages-1);
 const changeWeek=n=>{setWeek(n);setDayIndex(null);setPage(0);onClear();};
 const fmt=(d,opts)=>d.toLocaleDateString('en-GB',{...opts,timeZone:'Africa/Cairo'});
 return <div className={compact?"grid gap-2":"grid gap-3"}>
  <div className="flex items-center justify-between gap-2"><Button type="button" variant="outline" className={compact?"!h-8 !w-8 !p-0":undefined} aria-label="Previous week" disabled={busy||week===0} onClick={()=>changeWeek(week-1)}><ChevronLeft size={16}/></Button><strong className="text-sm">{fmt(dates[0],{day:'numeric',month:'short'})} – {fmt(dates[6],{day:'numeric',month:'short',year:'numeric'})}</strong><Button type="button" variant="outline" className={compact?"!h-8 !w-8 !p-0":undefined} aria-label="Next week" disabled={busy||week===3} onClick={()=>changeWeek(week+1)}><ChevronRight size={16}/></Button></div>
  <div className="grid grid-cols-7 gap-1">{dates.map((d,i)=>{const key=d.toISOString().slice(0,10),g=availability.groups.find(x=>x.day===key);return <Button key={key} type="button" variant={i===dayIndex?'default':'outline'} data-variant={i===dayIndex?'default':'outline'} aria-pressed={i===dayIndex} aria-label={fmt(d,{weekday:'long',day:'numeric',month:'long'})} disabled={busy} className={compact?"!h-auto min-w-0 flex-col !gap-0 px-0 !py-1":"h-auto min-w-0 flex-col gap-1 px-0 py-2"} onClick={()=>{setDayIndex(i);setPage(0);onClear();}}><span className="text-xs">{fmt(d,{weekday:'short'})}</span><strong>{d.getUTCDate()}</strong><span aria-hidden="true" className="text-xs">{g?.slots.some(x=>x.available===true)?'●':g?.slots.length?'○':'–'}</span></Button>})}</div>
  <div className="flex items-center justify-between gap-2"><strong className="text-sm">{fmt(dates[dayIndex],{weekday:'long',day:'numeric',month:'short'})}</strong><span className="ac-muted text-xs">{slots.filter(x=>x.available===true).length} available</span></div>
  {slots.length?<div className="grid grid-cols-3 gap-2">{slots.slice(current*pageSize,(current+1)*pageSize).map(slot=><AppointmentOption key={slot.start} slot={slot} busy={busy} selected={chosen?.start===slot.start} onSelect={()=>onSelect(slot,group)}/>)}</div>:<p className="ac-muted text-sm" role="status">{group?.failed?'Could not retrieve times for this day. Please refresh.':group?.reason==='OFFICE_HOURS_MISSING'?"Your advisor has not configured office hours yet.":'No office-hour slots for this day.'}</p>}
  {pages>1&&<div className="flex items-center justify-between"><Button type="button" variant="outline" aria-label="Previous times" disabled={current===0} onClick={()=>setPage(current-1)}><ChevronLeft size={16}/></Button><span className="ac-muted text-xs">Times {current+1} of {pages}</span><Button type="button" variant="outline" aria-label="Next times" disabled={current+1===pages} onClick={()=>setPage(current+1)}><ChevronRight size={16}/></Button></div>}
  <div className="flex items-center justify-between gap-2"><span className="ac-muted text-xs">● Available · ○ Unavailable</span>{(!compact||group?.failed)&&<Button type="button" variant="outline" disabled={busy} onClick={onRefresh}>Refresh</Button>}</div>
 </div>;
}
export default function AdvisingConnect({advisor=false}){const [taskFormOpen,setTaskFormOpen]=useState(false);const [rows,setRows]=useState([]),[id,setId]=useState(''),[messages,setMessages]=useState([]),[tasks,setTasks]=useState([]),[appointments,setAppointments]=useState([]),[text,setText]=useState(''),[query,setQuery]=useState(''),[reply,setReply]=useState(null),[tab,setTab]=useState('Messages'),[officeOpen,setOfficeOpen]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false),[typing,setTyping]=useState(false),[audio,setAudio]=useState(null),[recording,setRecording]=useState(false),[term,setTerm]=useState(''),[date,setDate]=useState(''),[slots,setSlots]=useState([]),[description,setDescription]=useState(''),[deadline,setDeadline]=useState(''),[hours,setHours]=useState([{day:1,start:'09:00',end:'12:00'}]),[duration,setDuration]=useState(30),[reschedule,setReschedule]=useState(null);const recorder=useRef(null),timer=useRef(null),stream=useRef(null);const base='/conversations/'+id;const rowsRef=useRef(rows);rowsRef.current=rows;const selected=rows.find(c=>c.id===id);const {terms,status:termStatus}=useAcademicTerms();
const [inlineErrors,setInlineErrors]=useState({});
const taskPending=useRef(new Map()), taskRevision=useRef(0);
const toggleTask=async(t)=>{
 const key=t._id,target=id;if(taskPending.current.has(key))return;
 const completed=!t.completedAt, optimistic=completed?new Date().toISOString():null;
 taskPending.current.set(key,optimistic);taskRevision.current++;
 setTasks(old=>old.map(x=>x._id===key?{...x,completedAt:optimistic}:x));
 try{const saved=await ac(base+'/tasks/'+key+'/complete','post',{completed});
 if(currentChat.current===target){setTasks(old=>old.map(x=>x._id===key?{...x,...saved}:x));toast.success(completed?'Task marked as completed.':'Task marked as pending.');}
 }catch(e){if(currentChat.current===target){setTasks(old=>old.map(x=>x._id===key?{...x,completedAt:t.completedAt}:x));toast.error(e.response?.data?.error?.message||e.message||'Could not update task.');}}
 finally{taskRevision.current++;taskPending.current.delete(key);if(currentChat.current===target)setTasks(old=>[...old]);}
};

 const [academicReference,setAcademicReference]=useState('');
const clearInline=key=>setInlineErrors(old=>({...old,[key]:''}));
const run=async(fn,key,success)=>{setBusy(true);setError('');if(key)clearInline(key);try{await fn();if(success)toast.success(success)}catch(e){const message=e.response?.data?.error?.message||e.message||'Request failed';if(key)setInlineErrors(old=>({...old,[key]:message}));else setError(message)}finally{setBusy(false)}};
const [sending,setSending]=useState(false);
const [debouncedQuery,setDebouncedQuery]=useState('');
const [messageResult,setMessageResult]=useState(null);
useEffect(()=>{const timeout=setTimeout(()=>setDebouncedQuery(query),300);return()=>clearTimeout(timeout)},[query]);
const resultCurrent=messageResult?.id===id && messageResult?.query===query;
const messageLoading=Boolean(id)&&(!resultCurrent||query!==debouncedQuery);
const messageFailed=resultCurrent&&messageResult.failed;
const visibleMessages=messageResult?.id===id?messages:[];
const messageStatus=messageLoading?(query?'Searching messages…':'Loading messages…'):messageFailed?'Could not load messages. Retrying…':visibleMessages.length===0?(query?'No matching messages found.':'Start your private advising conversation.'):null;
const threadRef=useRef(null);
const scrollState=useRef({key:null,last:null,nearBottom:true});
const lastMessageId=visibleMessages[visibleMessages.length-1]?.id;
const handleThreadScroll=()=>{
    const el=threadRef.current;
    if(el)scrollState.current.nearBottom=el.scrollHeight-el.scrollTop-el.clientHeight<=80;
};
useLayoutEffect(()=>{
    const el=threadRef.current;
    if(!el||!id||messageLoading||messageFailed||query||!resultCurrent){
        scrollState.current={key:null,last:null,nearBottom:true};
        return;
    }
    const previous=scrollState.current;
    const latest=visibleMessages[visibleMessages.length-1];
    const own=latest && selected && (advisor ? latest.senderId===selected.advisorId : latest.senderId!==selected.advisorId);
    if(previous.key!==id || (previous.last!==lastMessageId && (previous.nearBottom||own))){
        el.scrollTop=el.scrollHeight;
    }
    scrollState.current={key:id,last:lastMessageId,nearBottom:el.scrollHeight-el.scrollTop-el.clientHeight<=80};
},[id,tab,query,messageLoading,messageFailed,resultCurrent,lastMessageId,advisor,selected?.advisorId]);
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
const [messageSearchOpen,setMessageSearchOpen]=useState(false);
const [opening,setOpening]=useState(!advisor);const [directoryLoading,setDirectoryLoading]=useState(advisor);const initialConversation=useRef(null);
const pinPending=useRef(new Map()),pinRevision=useRef(new Map());
const [pinBusy,setPinBusy]=useState({});
const togglePin=async(target=id)=>{
 const row=rowsRef.current.find(c=>c.id===target);
 if(!row||pinPending.current.has(target))return;
 const previous=Boolean(row.pinned), next=!previous;
 pinPending.current.set(target,next);
 pinRevision.current.set(target,(pinRevision.current.get(target)||0)+1);
 setPinBusy(old=>({...old,[target]:true}));setError('');
 setRows(old=>old.map(c=>c.id===target?{...c,pinned:next}:c));
 try{
  const saved=await ac('/conversations/'+target+'/pin','patch',{pinned:next});
  setRows(old=>old.map(c=>c.id===target?{...c,pinned:typeof saved?.pinned==='boolean'?saved.pinned:next}:c));
  toast.success((typeof saved?.pinned==='boolean'?saved.pinned:next)?'Conversation pinned.':'Conversation unpinned.');
 }catch(e){
  setRows(old=>old.map(c=>c.id===target?{...c,pinned:previous}:c));
  setError(e.response?.data?.error?.message||e.message||'Could not update pinned conversation.');
 }finally{
  pinRevision.current.set(target,(pinRevision.current.get(target)||0)+1);
  pinPending.current.delete(target);setPinBusy(old=>({...old,[target]:false}));
 }
};
const list=async()=>{const revisions=new Map(pinRevision.current);const items=await ac('/conversations');setRows(old=>items.map(c=>{if(pinPending.current.has(c.id))return {...c,pinned:pinPending.current.get(c.id)};if((revisions.get(c.id)||0)!==(pinRevision.current.get(c.id)||0)){const current=old.find(r=>r.id===c.id);if(current)return {...c,pinned:current.pinned};}return c;}));if(!advisor)setId(current=>items.some(c=>c.id===current)?current:(items[0]?.id||''));};useEffect(()=>{if(advisor){list().catch(e=>setError(e.message)).finally(()=>setDirectoryLoading(false));}else{let active=true;setOpening(true);if(!initialConversation.current){initialConversation.current=(async()=>{let items=await ac('/conversations');if(!items.length){await ac('/conversations','post',{});items=await ac('/conversations');}return items;})();}initialConversation.current.then(items=>{if(active){setRows(items);setId(items[0]?.id||'');if(!items.length)setError('No assigned advisor conversation is available.');}}).catch(e=>{if(active)setError(e.response?.data?.error?.message||e.message);}).finally(()=>{if(active)setOpening(false);});return()=>{active=false;};}if(advisor)ac('/office-hours').then(o=>{if(o){setHours(o.windows.map(({day,start,end})=>({day,start,end})));setDuration(o.duration)}}).catch(e=>setError(e.message));},[advisor]);
useEffect(()=>{setMessages([]);setMessageResult(null);setTasks([]);setAppointments([]);setSlots([]);setReply(null);setAudio(null);setInlineErrors({})},[id]);
useEffect(()=>{if(!id||query!==debouncedQuery)return;let active=true;let running=false;const refresh=async()=>{if(running)return;running=true;const revision=messageRevision.current, taskVersion=taskRevision.current;try{const [m,t,a,ty]=await Promise.all([ac(base+'/messages'+(query?'?q='+encodeURIComponent(query):'')),ac(base+'/tasks'),ac(base+'/appointments'),ac(base+'/typing')]);if(!active)return;if(revision===messageRevision.current){setMessages(m);setMessageResult({id,query,failed:false});}if(taskVersion===taskRevision.current)setTasks(t.map(x=>taskPending.current.has(x._id)?{...x,completedAt:taskPending.current.get(x._id)}:x));setAppointments(a);setTyping(ty);const unread=m.filter(x=>!x.readAt && (advisor ? x.senderId!==rowsRef.current.find(c=>c.id===id)?.advisorId : x.senderId===rowsRef.current.find(c=>c.id===id)?.advisorId)).map(x=>x.id).slice(0,50);if(unread.length&&tab==='Messages'&&!query&&document.visibilityState==='visible')await ac(base+'/receipts','post',{ids:unread,read:true});await list();}catch(e){if(active){setMessageResult({id,query,failed:true});setError(e.response?.data?.error?.message||e.message);if([401,403,404].includes(e.response?.status)){setMessages([]);setTasks([]);setAppointments([]);setId('')}}}finally{running=false}};refresh();const t=setInterval(refresh,2000);return()=>{active=false;clearInterval(t)}},[id,query,debouncedQuery,tab]);
useEffect(()=>()=>{clearTimeout(timer.current);if(recorder.current?.state==='recording')recorder.current.stop();stream.current?.getTracks().forEach(t=>t.stop())},[]);
const start=()=>run(async()=>{const mime=['audio/webm','audio/ogg'].find(x=>MediaRecorder.isTypeSupported(x));if(!mime)throw Error('Recording unsupported in this browser');stream.current=await navigator.mediaDevices.getUserMedia({audio:true});const r=new MediaRecorder(stream.current,{mimeType:mime});recorder.current=r;const chunks=[];r.ondataavailable=e=>chunks.push(e.data);r.onstop=()=>{clearTimeout(timer.current);stream.current?.getTracks().forEach(t=>t.stop());setRecording(false);setAudio(new Blob(chunks,{type:mime}))};r.start();setRecording(true);timer.current=setTimeout(()=>{if(r.state==='recording')r.stop()},60000)},'message');
const [preview,setPreview]=useState('');useEffect(()=>{if(!audio){setPreview('');return}const u=URL.createObjectURL(audio);setPreview(u);return()=>URL.revokeObjectURL(u)},[audio]);

useEffect(()=>{setTaskFormOpen(false);setReschedule(null);setDescription('');setDeadline('');setAcademicReference('');setChosenSlot(null);},[id]);
const [taskFormRevision,setTaskFormRevision]=useState(0);
const [availabilityDays,setAvailabilityDays]=useState(28);
const [availability,setAvailability]=useState({key:'',groups:[],loading:true,errors:0,eligible:0});
const [chosenSlot,setChosenSlot]=useState(null);
const [availabilityRetry,setAvailabilityRetry]=useState(0);
const [directoryQuery,setDirectoryQuery]=useState('');
const [directoryFilter,setDirectoryFilter]=useState('All');
const cairoToday=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).filter(x=>x.type!=='literal').reduce((a,x)=>({...a,[x.type]:x.value}),{});
const todayKey=`${cairoToday.year}-${cairoToday.month}-${cairoToday.day}`;
const availabilityKey=JSON.stringify([id,todayKey,availabilityDays,availabilityRetry,reschedule,terms.map(t=>[t._id,t.termStartDate,t.termEndDate])]);
useEffect(()=>{
 if((advisor&&(!reschedule||tab!=='Appointments'))||!id||termStatus!=='success')return;
 let active=true;
 setChosenSlot(null);
 setAvailability({key:availabilityKey,groups:[],loading:true,errors:0,eligible:0});
 (async()=>{
  const groups=[];let errors=0,eligible=0;const reasons=[];
  for(let offset=0;offset<availabilityDays;offset+=7){
  await Promise.all(Array.from({length:Math.min(7,availabilityDays-offset)},async(_,j)=>{const i=offset+j;
   if(!active)return;
   const d=new Date(todayKey+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+i);
   const day=d.toISOString().slice(0,10);
   const matching=terms.filter(t=>String(t.termStartDate||'').slice(0,10)<=day&&day<=String(t.termEndDate||'').slice(0,10));
   
   eligible++;
   const termId=matching.length===1?matching[0]._id:'';
   try{const result=await ac(base+'/options?termId='+encodeURIComponent(termId)+'&date='+day+'&details=1'+(reschedule?'&ignore='+encodeURIComponent(reschedule):''));
    const verifiedSlots=Array.isArray(result)?result:result?.slots;
    if(!Array.isArray(verifiedSlots))throw Error('Invalid availability response');
    reasons.push(result.reason);
    const available=verifiedSlots;
    groups.push({day,termId,slots:available,reason:result?.reason});
   }catch{errors++;groups.push({day,termId,slots:[],failed:true});}
  }));
  }
  groups.sort((a,b)=>a.day.localeCompare(b.day));
  if(active)setAvailability({key:availabilityKey,groups,loading:false,errors,eligible,reasons});
 })();
 return()=>{active=false;};
},[advisor,id,termStatus,availabilityKey,tab]);
const availabilityLoading=availability.key!==availabilityKey||availability.loading;
const officeHoursMissing=!availabilityLoading&&availability.eligible>0&&!availability.errors&&!availability.groups.some(g=>g.slots.length)&&availability.reasons?.length>0&&availability.reasons.every(r=>r==='OFFICE_HOURS_MISSING');
const filteredRows=rows.filter(c=>(c.peerName||'Conversation').toLowerCase().includes(directoryQuery.trim().toLowerCase())&&(directoryFilter==='All'||(directoryFilter==='Unread'&&c.unreadCount>0)||(directoryFilter==='Awaiting reply'&&c.awaitingResponse))).sort((a,b)=>Number(Boolean(b.pinned))-Number(Boolean(a.pinned)));
const requestSelectedSlot=()=>{
 if((advisor&&!reschedule)||!id||busy||availabilityLoading||!chosenSlot||chosenSlot.key!==availabilityKey)return;
 const booking={termId:chosenSlot.termId,date:chosenSlot.day,start:chosenSlot.start};
 return run(async()=>{
  if(reschedule)await ac(base+'/appointments/'+reschedule+'/action','post',{action:'reschedule',booking});
  else await ac(base+'/appointments','post',booking);
  setReschedule(null);setChosenSlot(null);setAvailabilityRetry(n=>n+1);
 },'appointment',reschedule?'Rescheduling request sent.':'Appointment request sent.');
};
if(!advisor) return <main className="ac-student">
<AdvisorPageHeader variant="advisor" eyebrow="ADVISING STUDENT PORTAL" title="Advising Connect" description="Chat with your advisor, book appointments and track follow-up tasks." />
{error&&<p role="alert" className="text-destructive">{error}</p>}
<div className="ac-grid">
<section className="ac-panel ac-chat"><header className="ac-chat-head"><span className="ac-avatar">{selected?.peerName?.split(' ').slice(0,2).map(n=>n[0]).join('')||'A'}</span><div><h2>{selected?.peerName||'My advisor'}</h2><p>Academic Advisor</p><ChatPrivacy/></div></header>
<div className="ac-search"><Search size={17}/><Input disabled={!id} aria-label="Search messages" placeholder="Search messages" value={query} onChange={e=>setQuery(e.target.value)}/></div>
<div ref={threadRef} onScroll={handleThreadScroll} className="ac-thread" aria-label="Messages">{opening||messageLoading?<ChatLoading/>:(!id||messageStatus)&&(id&&!query&&!messageFailed&&!visibleMessages.length?<ConversationEmpty advisor={false} name={selected?.peerName}/>:<p className="ac-muted" role="status">{!id?'Advisor conversation unavailable.':messageStatus}</p>)}{!opening&&!messageLoading&&<ChatMessages items={visibleMessages} messages={messages} selected={selected} advisor={false} base={base} onReply={setReply}/>}</div>
{typing&&<ChatTyping name={selected?.peerName || "Your advisor"}/>}{reply&&<ReplyPreview reply={reply} messages={messages} selected={selected} advisor={advisor} onCancel={()=>setReply(null)}/>}

<InlineError message={inlineErrors.message}/>{recording ? (<LiveVoiceRecording stream={stream.current} onStop={()=>{if(recorder.current?.state==='recording')recorder.current.stop()}}/>) : preview ? (<div className="ac-preview"><audio controls src={preview}/><Button data-variant="default" disabled={!id||busy} onClick={sendVoice}><Send size={18} /></Button><Button data-variant="outline" variant="outline" disabled={busy} onClick={()=>{setAudio(null);clearInline('message')}}><Trash2 size={18} /></Button></div>) : !audio ? (<form className="ac-compose" onSubmit={sendText}><Button data-variant="outline" type="button" variant="outline" aria-label="Record voice note" disabled={!id||busy} onClick={start}><Mic size={18}/></Button><Input disabled={!id} aria-label="Message" aria-invalid={Boolean(inlineErrors.message)} placeholder="Type a message…" value={text} onChange={changeDraft}/><Button type="submit" data-variant="default" aria-label="Send message" disabled={!id||sending||!text.trim()}><Send size={18}/></Button></form>) : null}</section>
<aside className="ac-side"><section className="ac-panel ac-tools"><h2><CalendarDays size={20}/> {reschedule?'Reschedule appointment':'Book an appointment'}</h2>{!officeHoursMissing&&<p className="ac-muted">Next available times with {selected?.peerName||'your advisor'} · Cairo time</p>}<InlineError message={inlineErrors.appointment}/>{opening?<AppointmentNavigatorSkeleton/>:!id?<p className="ac-muted">Advisor conversation unavailable.</p>:termStatus==='error'?<p role="alert">Could not retrieve academic terms.</p>:termStatus==='loading'||availabilityLoading?<AppointmentNavigatorSkeleton/>:<><AppointmentNavigator compact={Boolean(reschedule)} key={`${id}:${reschedule||"book"}:${todayKey}`} availability={availability} today={todayKey} busy={busy} chosen={chosenSlot} onClear={()=>setChosenSlot(null)} onSelect={(slot,g)=>{clearInline("appointment");setChosenSlot({...slot,day:g.day,termId:g.termId,key:availabilityKey})}} onRefresh={()=>setAvailabilityRetry(n=>n+1)}/>{chosenSlot&&<p className="ac-muted">Selected: {stamp(chosenSlot.start)}{chosenSlot.end?' – '+chatTime(chosenSlot.end):''}</p>}{chosenSlot&&<div className="flex justify-end"><Button variant="default" data-variant="default" className="w-auto" disabled={busy||!chosenSlot||chosenSlot.key!==availabilityKey} onClick={requestSelectedSlot}>{reschedule?'Reschedule':'Request appointment'}</Button></div>}</>}{reschedule&&<AppointmentIcon label="Close rescheduling" disabled={busy} onClick={()=>{setReschedule(null);setChosenSlot(null);setSlots([])}}><X size={16}/></AppointmentIcon>}</section>{((opening||Boolean(id&&!messageResult))||appointments.length>0)&&<section className="ac-panel ac-tools ac-appointment-timeline"><h2><CalendarDays size={20}/> My appointments</h2>{!(opening||Boolean(id&&!messageResult))&&appointments.some(a=>a.status==='confirmed')&&<Button data-variant="outline" variant="outline" disabled={!id||busy} onClick={()=>run(()=>ac(base+'/calendar-sync','post',{}),undefined,'Appointments synced successfully.')}>Sync Google Calendar</Button>}{(opening||Boolean(id&&!messageResult))?<AdvisingRowsSkeleton kind="appointments" count={2}/>:<div className="ac-timeline">{appointments.map(a=><article className="ac-timeline-entry" key={a._id}><div className="ac-timeline-date"><strong>{new Date(a.start).toLocaleDateString('en-GB',{timeZone:'Africa/Cairo',day:'2-digit'})}</strong><span>{new Date(a.start).toLocaleDateString('en-GB',{timeZone:'Africa/Cairo',month:'short'})}</span></div><div className="ac-timeline-content"><div className="flex items-center justify-between gap-2 flex-wrap"><strong>Academic advising</strong><StatusBadge status={a.status}/></div><p className="ac-muted flex items-center gap-1"><Clock size={14}/>{appointmentDate(a.start,true)}</p>{['pending','confirmed'].includes(a.status)&&<div className="ac-actions"><AppointmentIcon label="Withdraw appointment" disabled={!id||busy} onClick={()=>run(()=>ac(base+'/appointments/'+a._id+'/action','post',{action:'cancel'}),undefined,'Appointment cancelled.')}><X size={16}/></AppointmentIcon><AppointmentIcon label="Reschedule appointment" disabled={busy} onClick={()=>{setChosenSlot(null);setReschedule(a._id);setTerm(a.termId);setSlots([])}}><CalendarClock size={18}/></AppointmentIcon></div>}<AppointmentHistory appointment={a}/></div></article>)}</div>}</section>}
<section className="ac-panel ac-tools"><div className="flex items-center justify-between gap-2 flex-wrap"><h2><ListChecks size={20}/> My follow-up tasks</h2>{!(opening||Boolean(id&&!messageResult))&&tasks.length>0&&<span className="ac-muted whitespace-nowrap">{tasks.filter(t=>t.completedAt).length} of {tasks.length} done</span>}</div>{(opening||Boolean(id&&!messageResult))?<AdvisingRowsSkeleton count={2}/>:<>{tasks.length===0&&<p className="ac-muted">No follow-up tasks yet.</p>}{[...tasks].sort((a,b)=>Number(Boolean(a.completedAt))-Number(Boolean(b.completedAt))).map(t=><article className="ac-item" key={t._id} style={{display:'flex',alignItems:'flex-start',gap:12,padding:'10px 0'}}><button type="button" role="checkbox" aria-checked={Boolean(t.completedAt)} aria-label={`${t.completedAt?'Unmark':'Complete'} ${t.description}`} disabled={!id||taskPending.current.has(t._id)} onClick={()=>toggleTask(t)} className="shrink-0 flex items-center justify-center rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-default" style={{width:20,height:20,marginTop:2,border:'1px solid var(--ac-line)',background:t.completedAt?'var(--ac-mint)':'var(--ac-paper)',color:'var(--ac-brown)'}}>{t.completedAt&&<Check size={14}/>}</button><div className="min-w-0 flex-1 grid gap-1"><strong className={t.completedAt?'line-through break-words':'break-words'}>{t.description}</strong><p className="ac-muted">Due {new Date(t.deadline).toLocaleDateString('en-GB',{day:'numeric',month:'short',...(new Date(t.deadline).getFullYear()!==new Date().getFullYear()?{year:'numeric'}:{})})} · {new Date(t.deadline).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}</p><TaskReference task={t}/></div></article>)}</>}</section></aside></div></main>;
return <main className="ac-student ac-advisor"><AdvisorPageHeader title="Advising Connect" description="Communicate with your advisees, manage appointments and track follow-up tasks." action={advisor&&<Button type="button" variant="outline" className="ac-office-trigger group cursor-pointer transition-all duration-150 hover:brightness-110 hover:shadow-md active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4" aria-haspopup="dialog" aria-expanded={officeOpen} onClick={()=>setOfficeOpen(true)}><CalendarDays size={16}/>Manage office hours<ChevronRight size={15} aria-hidden="true" className="transition-transform duration-150 group-hover:translate-x-0.5"/></Button>} />{error&&<p role="alert" className="text-destructive">{error}</p>}<div className="ac-advisor-grid" data-active={Boolean(id)}><aside className="ac-panel ac-directory"><h2>Messages <span className="ac-directory-total">{rows.reduce((sum,c)=>sum+(Number(c.unreadCount)||0),0)} unread</span></h2>{!advisor&&<Button disabled={busy} onClick={()=>run(async()=>{const c=await ac('/conversations','post',{});await list();setId(c.id)})}>Contact my advisor</Button>}<div className="ac-directory-search"><Search size={16}/><Input aria-label="Search students" placeholder="Search students" value={directoryQuery} onChange={e=>setDirectoryQuery(e.target.value)}/></div><div className="ac-directory-filters">{['All','Unread','Awaiting reply'].map(f=><Button key={f} type="button" variant="outline" data-variant="outline" aria-pressed={directoryFilter===f} onClick={()=>setDirectoryFilter(f)}>{f}</Button>)}</div><div className="ac-directory-list">{directoryLoading&&<AdvisingRowsSkeleton kind="conversations" count={5}/>}{!directoryLoading&&!filteredRows.length&&<div className="ac-timeline-empty" role="status">{directoryQuery.trim()?<Search size={26}/>:directoryFilter==='Unread'?<MailCheck size={26}/>:directoryFilter==='Awaiting reply'?<CheckCheck size={26}/>:<MessagesSquare size={26}/>}<strong>{directoryQuery.trim()?'No matching students':directoryFilter==='Unread'?"You’re all caught up":directoryFilter==='Awaiting reply'?'No pending replies':'No conversations yet'}</strong><p className="ac-muted">{directoryQuery.trim()?'Try another name.':directoryFilter==='Unread'?'No unread messages.':directoryFilter==='Awaiting reply'?'No conversations awaiting your reply.':'Student conversations will appear here.'}</p></div>}{filteredRows.map(c=><div className="ac-directory-item" key={c.id}><Button variant="outline" className="ac-directory-row" data-selected={id===c.id} data-unread={c.unreadCount>0} disabled={recording} onClick={()=>setId(c.id)}><span className="ac-avatar">{c.peerName?.split(' ').slice(0,2).map(n=>n[0]).join('')||'C'}</span><span className="ac-directory-name">{c.peerName||'Conversation'}{c.awaitingResponse&&<small>Awaiting reply</small>}</span>{Boolean(c.unreadCount)&&<span className="ac-directory-count" aria-label={`${c.unreadCount} unread messages`}>{c.unreadCount}</span>}</Button>{advisor&&<Button type="button" variant="ghost" className="ac-row-pin" aria-label={c.pinned?"Unpin conversation":"Pin conversation"} aria-pressed={Boolean(c.pinned)} disabled={Boolean(pinBusy[c.id])} onClick={()=>togglePin(c.id)}><Pin size={13} fill={c.pinned?"currentColor":"none"}/></Button>}</div>)}</div></aside><section className="ac-panel ac-advisor-workspace" data-view={id&&tab==='Messages'?'messages':'other'}>{id&&<><header className="ac-chat-head"><span className="ac-avatar">{selected?.peerName?.split(' ').slice(0,2).map(n=>n[0]).join('')||'S'}</span><div><h2>{selected?.peerName||'Student'}</h2><p>Advising Student</p><ChatPrivacy/></div>{tab==='Messages'&&<Button type="button" variant="ghost" className="ac-header-icon" aria-label={messageSearchOpen?"Close message search":"Search messages"} aria-expanded={messageSearchOpen} onClick={()=>{if(messageSearchOpen)setQuery('');setMessageSearchOpen(!messageSearchOpen)}}>{messageSearchOpen?<X size={18}/>:<Search size={18}/>}</Button>}</header><nav className="ac-directory-filters ac-chat-tabs" aria-label="Conversation sections">{['Messages','Appointments','Tasks'].map(t=><Button key={t} type="button" variant="outline" data-variant="outline" aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</Button>)}</nav></>}{!id?(directoryLoading?<ChatLoading/>:<div className="ac-advisor-unselected" role="status"><span className="ac-empty-art"><MessagesSquare size={42} strokeWidth={1.4} aria-hidden="true"/></span><h2>Your conversations</h2><p>Select a student to start chatting.</p></div>):tab==='Messages'?<>{messageSearchOpen&&<div className="ac-search ac-advisor-search"><Search size={17}/><Input autoFocus placeholder="Search messages" aria-label="Search messages" value={query} onChange={e=>setQuery(e.target.value)}/></div>}<div ref={threadRef} onScroll={handleThreadScroll} className="ac-thread ac-advisor-thread" aria-label="Messages">{messageLoading?<ChatLoading/>:messageStatus&&(!query&&!messageFailed&&!visibleMessages.length?<ConversationEmpty advisor name={selected?.peerName}/>:<p role="status" className="text-muted-foreground">{messageStatus}</p>)}{!messageLoading&&<ChatMessages items={visibleMessages} messages={messages} selected={selected} advisor={advisor} base={base} onReply={setReply}/>}</div>{typing&&<ChatTyping name={selected?.peerName || "Student"}/>}{reply&&<ReplyPreview reply={reply} messages={messages} selected={selected} advisor={advisor} onCancel={()=>setReply(null)}/>}<InlineError message={inlineErrors.message}/><form className="ac-compose" onSubmit={sendText}>{!recording&&!audio&&<Button data-variant="outline" type="button" variant="outline" aria-label="Record voice note" title="Record voice note" disabled={busy} onClick={start}><Mic size={18}/></Button>}<Input aria-label="Message" placeholder="Type a message…" aria-invalid={Boolean(inlineErrors.message)} value={text} onChange={changeDraft}/><Button data-variant="default" type="submit" aria-label="Send message" disabled={!id||sending||!text.trim()}><Send size={18}/></Button></form>{recording ? (<LiveVoiceRecording stream={stream.current} onStop={()=>{if(recorder.current?.state==='recording')recorder.current.stop()}}/>) : null}{preview&&<div className="ac-preview"><audio controls src={preview}/><Button data-variant="default" aria-label="Send recording" disabled={busy} onClick={sendVoice}><Send size={18}/></Button><Button data-variant="outline" aria-label="Discard recording" variant="outline" onClick={()=>{setAudio(null);clearInline('message')}}><Trash2 size={18}/></Button></div>}</>:tab==='Appointments'?<div className="ac-workflow">{!reschedule&&<div className="ac-workflow-heading"><h2>Appointments</h2><span className="ac-muted">Cairo time</span></div>}<InlineError message={inlineErrors.appointment}/>{!resultCurrent||messageFailed?(messageFailed?<p className="ac-muted" role="status">Could not verify appointments. Retrying…</p>:<AdvisingRowsSkeleton kind="appointments"/>):appointments.length===0?<div className="ac-timeline-empty" role="status"><CalendarDays size={32}/><strong>No appointments yet</strong><p className="ac-muted">Student appointment requests will appear here.</p></div>:reschedule&&appointments.some(a=>a._id===reschedule)?appointments.filter(a=>a._id===reschedule).map(a=><div key={a._id}><div className="grid gap-2 min-w-0"><div className="flex items-center justify-between gap-2"><strong>Reschedule appointment</strong><AppointmentIcon label="Close rescheduling" disabled={busy} onClick={()=>{setReschedule(null);setChosenSlot(null);clearInline('appointment')}}><X size={18}/></AppointmentIcon></div><p className="ac-muted text-sm">Current: {appointmentDate(a.start)} · Cairo time</p>{termStatus==='error'?<p>Could not retrieve academic terms.</p>:termStatus==='loading'||availabilityLoading?<AppointmentNavigatorSkeleton/>:<AppointmentNavigator compact key={`${id}:${reschedule||"book"}:${todayKey}`} availability={availability} today={todayKey} busy={busy} chosen={chosenSlot} onClear={()=>setChosenSlot(null)} onSelect={(slot,g)=>{clearInline("appointment");setChosenSlot({...slot,day:g.day,termId:g.termId,key:availabilityKey})}} onRefresh={()=>setAvailabilityRetry(n=>n+1)}/>}<div className="flex items-center justify-between gap-2 flex-wrap"><div className="ac-muted text-sm">{chosenSlot?<>New appointment: {appointmentDate(chosenSlot.start)}</>:'Select a new time'}</div><Button type="button" variant="default" data-variant="default" className="w-auto shrink-0" disabled={busy||availabilityLoading||!chosenSlot||chosenSlot.key!==availabilityKey} onClick={requestSelectedSlot}>Reschedule</Button></div></div></div>):<div className="ac-timeline">{appointments.map(a=><article key={a._id} className="ac-timeline-entry"><><div className="ac-timeline-date"><strong>{new Date(a.start).toLocaleDateString('en-GB',{timeZone:'Africa/Cairo',day:'2-digit'})}</strong><span>{new Date(a.start).toLocaleDateString('en-GB',{timeZone:'Africa/Cairo',month:'short'})}</span></div><div className="ac-timeline-content"><div className="flex items-center justify-between gap-2 flex-wrap"><strong>Academic advising</strong><StatusBadge status={a.status}/></div><p className="ac-muted flex items-center gap-1"><Clock size={14}/>{appointmentDate(a.start,true)}</p>{['pending','confirmed'].includes(a.status)&&<div className="flex items-center gap-3 flex-wrap">{a.status==='pending'&&<><Button type="button" data-variant="default" variant="default" disabled={busy} onClick={()=>run(()=>ac(base+'/appointments/'+a._id+'/action','post',{action:'confirm'}),'appointment','Appointment confirmed.')}>Confirm</Button><button type="button" className="text-sm cursor-pointer disabled:opacity-50" style={{color:'var(--ui-error-text)'}} disabled={busy} onClick={()=>run(()=>ac(base+'/appointments/'+a._id+'/action','post',{action:'decline'}),'appointment','Appointment declined.')}>Decline</button></>}{a.status==='confirmed'&&<AppointmentIcon label="Withdraw appointment" disabled={busy} onClick={()=>run(()=>ac(base+'/appointments/'+a._id+'/action','post',{action:'cancel'}),'appointment','Appointment cancelled.')}><X size={16}/></AppointmentIcon>}<button type="button" className="ml-auto text-sm underline underline-offset-2 cursor-pointer disabled:opacity-50" style={{color:'var(--directory-espresso-header)'}} disabled={busy} onClick={()=>{setChosenSlot(null);setReschedule(a._id);setAvailabilityDays(28);setAvailabilityRetry(n=>n+1);clearInline('appointment')}}>Reschedule</button></div>}<AppointmentHistory appointment={a}/></div></></article>)}</div>}</div>:<div className="ac-workflow"><div className="ac-workflow-heading"><h2>Follow-up tasks</h2><Button type="button" variant="outline" aria-expanded={taskFormOpen} onClick={()=>setTaskFormOpen(v=>!v)}>{taskFormOpen?'Close':'Assign task'}</Button></div>{taskFormOpen&&<form className="ac-workflow-form ac-task-compact" noValidate onSubmit={e=>{e.preventDefault();if(busy)return;const descriptionError=!description.trim()?"Enter a task description.":"";const deadlineError=!validTaskDeadline(deadline)?"Enter a valid future deadline.":"";setInlineErrors(old=>({...old,task:"",taskDescription:descriptionError,taskDeadline:deadlineError}));if(descriptionError||deadlineError)return;run(async()=>{await ac(base+'/tasks','post',{description,deadline:new Date(deadline).toISOString(),...(academicReference?{academicReference}:{})});setDescription('');setDeadline('');setAcademicReference('');setTaskFormRevision(n=>n+1);setTaskFormOpen(false);},'task','Task assigned successfully.')}}><InlineError message={inlineErrors.task}/><label className="ac-task-description"><Input aria-label="Task description" aria-invalid={Boolean(inlineErrors.taskDescription)} maxLength={1000} placeholder="e.g. Review your graduation plan" value={description} onChange={e=>{clearInline('task');clearInline('taskDescription');setDescription(e.target.value)}}/></label><InlineError message={inlineErrors.taskDescription}/><label className="ac-task-description"><span className="ac-muted text-sm">Academic reference (optional)</span><select className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm" aria-label="Academic reference" value={academicReference} disabled={busy} onChange={e=>setAcademicReference(e.target.value)}><option value="">No academic reference</option>{Object.entries(TASK_REFERENCES).map(([key,reference])=><option key={key} value={key}>{reference.label}</option>)}</select></label><TaskDeadlinePicker key={`${id}:${taskFormRevision}`} value={deadline} disabled={busy} validationError={inlineErrors.taskDeadline} onChange={value=>{clearInline('task');clearInline('taskDeadline');setDeadline(value)}}/></form>}<p className="ac-muted text-sm">{tasks.length} assigned · {tasks.filter(t=>t.completedAt).length} completed</p>{!resultCurrent||messageFailed?(messageFailed?<p className="ac-muted" role="status">Could not verify tasks. Retrying…</p>:<AdvisingRowsSkeleton kind="tasks"/>):!tasks.length?(<div className="ac-timeline-empty" role="status"><ListChecks size={26} aria-hidden="true"/><strong>No tasks assigned yet</strong><p className="ac-muted">Assigned tasks will appear here.</p></div>):tasks.map(t=><article key={t._id} className="ac-workflow-task"><div><strong>{t.description}</strong><p className="ac-muted">Due {appointmentDate(t.deadline)}</p><TaskReference task={t} advisor/></div><StatusBadge status={t.completedAt?'completed':Date.parse(t.deadline)<Date.now()?'overdue':'pending'}/></article>)}</div>}</section></div>{officeOpen&&<OfficeHoursBuilder hours={hours} setHours={setHours} duration={duration} setDuration={setDuration} busy={busy} error={inlineErrors.office} onClose={()=>{setOfficeOpen(false);clearInline('office')}} onSave={(windows,duration)=>run(async()=>{await ac('/office-hours','put',{windows,duration});setHours(windows);setDuration(duration);setOfficeOpen(false)},'office','Office hours updated successfully.')}/>}</main>}
