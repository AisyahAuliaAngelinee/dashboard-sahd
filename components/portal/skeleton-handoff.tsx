'use client';
import type {ReactNode} from 'react';
import {AnimatePresence,motion} from 'framer-motion';
import {Skeleton} from '@/components/ui/skeleton';

const EASE=[.22,1,.36,1] as const;
/**
 * Skeleton handoff: while `loading`, a skeleton shaped like the content is shown; when data arrives the
 * skeleton blurs out and the real content fades/settles into the same spot (both share one grid cell).
 */
export function SkeletonHandoff({loading,skeleton,children,className=''}:{loading:boolean;skeleton:ReactNode;children:ReactNode;className?:string}){
 return <div className={`skeleton-handoff ${className}`} aria-busy={loading||undefined}><AnimatePresence initial={false} mode="popLayout">{loading?<motion.div key="skeleton" className="skeleton-handoff-layer" aria-hidden initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0,filter:'blur(6px)',scale:.985,transition:{duration:.28,ease:EASE}}}>{skeleton}</motion.div>:<motion.div key="content" className="skeleton-handoff-layer" initial={{opacity:0,y:8,filter:'blur(4px)'}} animate={{opacity:1,y:0,filter:'blur(0px)'}} transition={{duration:.38,ease:EASE,delay:.05}}>{children}</motion.div>}</AnimatePresence></div>;
}
const widths=['72%','54%','86%','63%','78%','48%'];
export function TableSkeleton({rows=6,columns=5}:{rows?:number;columns?:number}){
 return <div className="skeleton-table" role="presentation"><div className="skeleton-table-head">{Array.from({length:columns},(_,i)=><Skeleton key={i} className="h-3" style={{width:i?'55%':'38%'}}/>)}</div>{Array.from({length:rows},(_,r)=><div key={r} className="skeleton-table-row" style={{gridTemplateColumns:`repeat(${columns},minmax(0,1fr))`}}>{Array.from({length:columns},(_,c)=><Skeleton key={c} className={c===columns-1?'h-8 w-8 justify-self-end rounded-full':'h-3.5'} style={c===columns-1?undefined:{width:widths[(r+c)%widths.length]}}/>)}</div>)}</div>;
}
export function ListSkeleton({rows=5,avatar=true}:{rows?:number;avatar?:boolean}){
 return <div className="skeleton-list" role="presentation">{Array.from({length:rows},(_,i)=><div key={i} className="skeleton-list-row">{avatar&&<Skeleton className="size-10 shrink-0 rounded-full"/>}<div className="grid flex-1 gap-2"><Skeleton className="h-3.5" style={{width:widths[i%widths.length]}}/><Skeleton className="h-3" style={{width:widths[(i+2)%widths.length]}}/></div></div>)}</div>;
}
export function ChatSkeleton({rows=5}:{rows?:number}){
 return <div className="skeleton-chat" role="presentation">{Array.from({length:rows},(_,i)=><div key={i} className="skeleton-chat-row" data-side={i%2?'right':'left'}><Skeleton className="h-12 rounded-2xl" style={{width:widths[i%widths.length]}}/></div>)}</div>;
}
export function CardsSkeleton({count=6}:{count?:number}){
 return <div className="skeleton-cards" role="presentation">{Array.from({length:count},(_,i)=><div key={i} className="skeleton-card"><Skeleton className="aspect-video w-full rounded-xl"/><Skeleton className="h-3.5 w-3/4"/><Skeleton className="h-3 w-1/2"/></div>)}</div>;
}
export function BlockSkeleton({lines=4}:{lines?:number}){
 return <div className="skeleton-block" role="presentation">{Array.from({length:lines},(_,i)=><Skeleton key={i} className="h-3.5" style={{width:widths[i%widths.length]}}/>)}</div>;
}
/** Placeholder rows inside an existing <tbody> while the table data loads. */
export function TableRowsSkeleton({rows=6,columns}:{rows?:number;columns:number}){
 return <>{Array.from({length:rows},(_,r)=><tr key={r} className="skeleton-row" aria-hidden>{Array.from({length:columns},(_,c)=><td key={c}><Skeleton className="h-3.5" style={{width:c===columns-1?'28px':widths[(r+c)%widths.length]}}/></td>)}</tr>)}</>;
}
