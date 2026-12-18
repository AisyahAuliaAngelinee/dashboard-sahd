'use client';
import {useCallback,useEffect,useState,type SetStateAction} from 'react';
import {createPortal} from 'react-dom';
import {AnimatePresence,motion} from 'framer-motion';
import {AlertCircle,CheckCircle2,Info,X} from 'lucide-react';
type Kind='error'|'notice'|'success';
type Feedback={message:string;kind:Kind};
const SUCCESS=/\b(saved|tersimpan|disimpan|berhasil|success|copied|disalin|exported|diekspor|created|dibuat|updated|diperbarui|deleted|dihapus|removed|restored|dipulihkan|sent|terkirim|uploaded|diunggah|added|ditambahkan|attached|done|selesai|siap|ready|approved|disetujui|completed|diselesaikan|moved|dipindahkan|diisi|filled)\b/i;
const FAILURE=/\b(gagal|failed|error|tidak dapat|tidak bisa|cannot|could not|invalid|tidak valid)\b/i;
/** Notices that describe a completed action are shown as success toasts. */
export function feedbackKind(message:string,kind:Kind):Kind{if(kind!=='notice')return kind;if(FAILURE.test(message))return 'error';return SUCCESS.test(message)?'success':kind}
export function showFeedback(message:string,kind:Kind='error'){
 if(message.trim()&&typeof window!=='undefined')window.dispatchEvent(new CustomEvent<Feedback>('sahd-feedback',{detail:{message,kind:feedbackKind(message,kind)}}));
}
/** Shared feedback state keeps field-level context while also announcing it globally. */
export function useFeedbackState(initial='',kind:Kind='error'){
 const [value,setValue]=useState(initial);
 useEffect(()=>{if(initial)showFeedback(initial,kind)},[]);
 const update=useCallback((next:SetStateAction<string>)=>{setValue(previous=>typeof next==='function'?next(previous):next);if(typeof next==='string'&&next)showFeedback(next,kind)},[kind]);
 return [value,update] as const;
}
const ICONS={error:AlertCircle,notice:Info,success:CheckCircle2};
const DURATION=5200;
export default function FeedbackToast(){
 const [items,setItems]=useState<(Feedback&{id:number})[]>([]),[mounted,setMounted]=useState(false);
 const dismiss=useCallback((id:number)=>setItems(items=>items.filter(row=>row.id!==id)),[]);
 useEffect(()=>{setMounted(true);let sequence=0;const timers=new Set<ReturnType<typeof setTimeout>>();
  const receive=(event:Event)=>{const detail=(event as CustomEvent<Feedback>).detail;if(!detail?.message)return;const id=++sequence;setItems(items=>[...items.filter(item=>item.message!==detail.message),{...detail,id}].slice(-4));const timer=setTimeout(()=>{setItems(items=>items.filter(item=>item.id!==id));timers.delete(timer)},detail.kind==='error'?7000:DURATION);timers.add(timer)};
  let invalidPending=false;const invalid=(event:Event)=>{event.preventDefault();if(invalidPending)return;invalidPending=true;queueMicrotask(()=>{invalidPending=false});const field=event.target;if(field instanceof HTMLInputElement||field instanceof HTMLTextAreaElement||field instanceof HTMLSelectElement){showFeedback(field.validationMessage||'Please complete the required field.');field.focus()}};
  const unexpected=()=>showFeedback('Terjadi kesalahan. Silakan coba kembali atau muat ulang halaman.');
  window.addEventListener('error',unexpected);window.addEventListener('unhandledrejection',unexpected);
  window.addEventListener('sahd-feedback',receive);document.addEventListener('invalid',invalid,true);
  return()=>{window.removeEventListener('error',unexpected);window.removeEventListener('unhandledrejection',unexpected);window.removeEventListener('sahd-feedback',receive);document.removeEventListener('invalid',invalid,true);timers.forEach(clearTimeout)};
 },[]);
 if(!mounted)return null;
 return createPortal(<ol className="feedback-toasts" aria-label="Notifications"><AnimatePresence initial={false}>{items.map(item=>{const Icon=ICONS[item.kind];return <motion.li layout key={item.id} className="feedback-toast" data-kind={item.kind} role={item.kind==='error'?'alert':'status'} initial={{opacity:0,y:-18,scale:.94,filter:'blur(4px)'}} animate={{opacity:1,y:0,scale:1,filter:'blur(0px)'}} exit={{opacity:0,scale:.92,y:-10,filter:'blur(4px)',transition:{duration:.18}}} transition={{type:'spring',stiffness:420,damping:32}} drag="x" dragConstraints={{left:0,right:0}} dragElastic={.6} onDragEnd={(_,info)=>{if(Math.abs(info.offset.x)>90)dismiss(item.id)}}><span className="feedback-toast-icon"><Icon size={18}/></span><span className="feedback-toast-text">{item.message}</span><button type="button" aria-label="Dismiss notification" onClick={()=>dismiss(item.id)}><X size={15}/></button><motion.i className="feedback-toast-progress" initial={{scaleX:1}} animate={{scaleX:0}} transition={{duration:(item.kind==='error'?7000:DURATION)/1000,ease:'linear'}}/></motion.li>})}</AnimatePresence></ol>,document.body);
}
