'use client';
import {useId,type ReactNode} from 'react';
import {LayoutGroup,motion} from 'framer-motion';

/** Scopes a set of toggle buttons so their active pill glides between them (tap pill glide). */
export function GlideGroup({children}:{children:ReactNode}){const id=useId();return <LayoutGroup id={id}>{children}</LayoutGroup>}
/** Render inside the active toggle button; the pill glides to whichever button renders it next. */
export function GlidePill({active,layoutId='glide-pill'}:{active:boolean;layoutId?:string}){
 return active?<motion.span aria-hidden layoutId={layoutId} className="glide-pill" transition={{type:'spring',stiffness:520,damping:36,mass:.8}}/>:null;
}
