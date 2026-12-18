'use client';
import {AnimatePresence,motion} from 'framer-motion';
import {AlertCircle,CheckCircle2,Info,TriangleAlert} from 'lucide-react';
import {Alert,AlertDescription,AlertTitle} from '@/components/ui/alert';
import {feedbackKind} from '@/components/runtime/feedback-toast';
type Kind='error'|'notice'|'success'|'warning';
const ICON={error:AlertCircle,notice:Info,success:CheckCircle2,warning:TriangleAlert};
const VARIANT={error:'destructive',notice:'info',success:'success',warning:'default'} as const;
/** Animated shadcn alert for inline form and page feedback. Renders nothing when the message is empty. */
export function InlineAlert({message,kind='error',title,className}:{message?:string|null;kind?:Kind;title?:string;className?:string}){
 const resolved:Kind=kind==='notice'?feedbackKind(message||'','notice'):kind;const Icon=ICON[resolved];
 return <AnimatePresence initial={false}>{message?<motion.div key="alert" className={`inline-alert-wrap ${className||''}`} initial={{opacity:0,height:0,y:-6}} animate={{opacity:1,height:'auto',y:0}} exit={{opacity:0,height:0,y:-6}} transition={{duration:.22,ease:[.22,1,.36,1]}}><Alert variant={VARIANT[resolved]} data-kind={resolved} className="inline-alert" role={resolved==='error'?'alert':'status'}><Icon/>{title&&<AlertTitle>{title}</AlertTitle>}<AlertDescription>{message}</AlertDescription></Alert></motion.div>:null}</AnimatePresence>;
}
