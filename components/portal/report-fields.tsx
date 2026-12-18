'use client';
import {LocalizedView} from '@/components/portal/localized-view';

import {useState} from 'react';
import {CalendarIcon,Check,ChevronDown,UsersRound,X} from 'lucide-react';
import {AnimatePresence,motion} from 'framer-motion';
import {Calendar} from '@/components/ui/calendar';
import {Popover,PopoverContent,PopoverTrigger} from '@/components/ui/popover';
import {Select,SelectTrigger,SelectValue,SelectContent,SelectGroup,SelectItem} from '@/components/ui/select';
import {Button} from '@/components/ui/button';
import {Command,CommandInput,CommandList,CommandEmpty,CommandGroup,CommandItem} from '@/components/ui/command';
import {PickerMotion,TimeField} from './date-field';
import {usePortal} from './provider';
import type {MedicalDraft} from '@/lib/medical-report';

export function ReportSelect({label,value,onChange,items,placeholder='Pilih',id,className=''}:{label:string;value:string;onChange:(value:string)=>void;items:{value:string;label:string}[];placeholder?:string;id?:string;className?:string}){return <LocalizedView>{<Select items={items} value={value||null} onValueChange={v=>onChange(v||'')}><SelectTrigger id={id} aria-label={label} className={`report-select-trigger ${className}`}><SelectValue placeholder={placeholder}/></SelectTrigger><SelectContent alignItemWithTrigger={false} align="start" className="report-select-popup"><SelectGroup>{items.map(item=><SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectGroup></SelectContent></Select>}</LocalizedView>}

export function ReportDatePicker({label,value,onChange,withTime=false,allowFuture=false}:{label:string;value:string;onChange:(value:string)=>void;withTime?:boolean;allowFuture?:boolean}){
 const [open,setOpen]=useState(false);
 const match=value.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
 const date=match?new Date(Number(match[3]),Number(match[2])-1,Number(match[1])):undefined;
 const time=value.match(/\d{2}:\d{2}(?::\d{2})?/)?.[0]||'00:00:00';
 function changeDate(d:Date|undefined){if(!d)return;const day=`${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`;onChange(withTime?`${day} ${time} GMT+7`:day);if(!withTime)setOpen(false)}
 return <LocalizedView>{<Popover open={open} onOpenChange={setOpen}><PopoverTrigger render={<Button variant="outline" className="report-date-trigger" data-empty={!value}/>} aria-label={label}><CalendarIcon size={16}/><span>{value||'Pilih tanggal'}</span></PopoverTrigger><PopoverContent className="report-calendar-popup w-auto p-0" align="start"><PickerMotion><Calendar mode="single" selected={date} defaultMonth={date} onSelect={changeDate} captionLayout="dropdown" startMonth={new Date(1900,0)} endMonth={new Date((withTime||allowFuture)?2100:new Date().getFullYear(),11)} disabled={withTime||allowFuture?undefined:{after:new Date()}}/>{withTime&&<div className="report-time-picker"><span>Waktu (GMT+7)</span><TimeField seconds label={`Jam ${label}`} value={time} onChange={t=>{const day=value.split(' ')[0];if(day)onChange(`${day} ${t} GMT+7`)}}/><Button type="button" size="sm" className="report-time-done" onClick={()=>setOpen(false)}>Selesai</Button></div>}</PickerMotion></PopoverContent></Popover>}</LocalizedView>
}
export function PatientField({name,draft,onChange}:{name:string;draft:MedicalDraft;onChange:(key:string,value:string)=>void}){
 const value=draft.fields[name]||'';
 if(name==='Date of Birth')return <LocalizedView>{<ReportDatePicker label={name} value={value} onChange={v=>onChange(name,v)}/>}</LocalizedView>;
 if(name==='Gender')return <LocalizedView>{<ReportSelect label={name} value={value||'Men'} onChange={v=>onChange(name,v)} items={['Men','Woman'].map(value=>({value,label:value}))}/>}</LocalizedView>;
 if(name==='Weight'){const match=value.match(/^([\d.]+)\s*(KG|Gram)?$/i);return <LocalizedView>{<div className="report-weight"><input aria-label="Weight" type="number" min={0} step="any" value={match?.[1]||''} onChange={e=>onChange(name,e.target.value?`${e.target.value} ${match?.[2]||'KG'}`:'')}/><ReportSelect label="Weight unit" className="report-weight-unit" value={match?.[2]||'KG'} onChange={v=>onChange(name,`${match?.[1]||'0'} ${v}`)} items={['KG','Gram'].map(value=>({value,label:value}))}/></div>}</LocalizedView>}
 return <LocalizedView>{<input aria-label={name} type={name==='Age'?'number':'text'} min={name==='Age'?0:undefined} step={name==='Age'?1:undefined} value={value} onChange={e=>onChange(name,e.target.value)}/>}</LocalizedView>;
}
export function MedicalTeamFields({draft,onAssistantsChange,surgeon}:{draft:MedicalDraft;surgeon:React.ReactNode;onAssistantsChange:(ids:string[],names:string)=>void}){
 const {members}=usePortal();const [open,setOpen]=useState(false);const assistants=(draft.fields['Assistant Operation']||'').split('\n').filter(Boolean);
 const selectedIds=draft.assistantIds??members.filter(member=>assistants.includes(member.name)&&members.filter(m=>m.name===member.name).length===1).map(member=>member.id);
 function toggle(id:string){const ids=selectedIds.includes(id)?selectedIds.filter(value=>value!==id):[...selectedIds,id];onAssistantsChange(ids,ids.map(value=>members.find(m=>m.id===value)?.name).filter(Boolean).join('\n'))}
 const initials=(name:string)=>name.split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase();
 const chosen=selectedIds.map(id=>members.find(m=>m.id===id)).filter((m):m is NonNullable<typeof m>=>!!m);
 return <LocalizedView>{<>{surgeon}<div className="report-team-assistants"><span id="assistant-operation-label">Assistant Operation</span><Popover open={open} onOpenChange={setOpen}><PopoverTrigger className="report-assistant-trigger" aria-labelledby="assistant-operation-label" data-empty={!chosen.length}><UsersRound size={16} aria-hidden/><span>{chosen.length?`${chosen.length} assistant dipilih`:'Pilih assistant…'}</span><ChevronDown size={16} aria-hidden className="report-assistant-chevron"/></PopoverTrigger><PopoverContent className="report-member-popup" align="start"><Command><CommandInput placeholder="Cari member…" aria-label="Cari assistant"/><CommandList><CommandEmpty>Member tidak ditemukan.</CommandEmpty><CommandGroup>{members.map(member=>{const on=selectedIds.includes(member.id);return <CommandItem key={member.id} value={member.name+' '+member.id} onSelect={()=>toggle(member.id)} data-checked={on}><span className="report-member-avatar" aria-hidden>{initials(member.name)}</span><span className="report-member-text"><b>{member.name}</b>{member.position&&<small>{member.position}</small>}</span><span className="report-member-check" aria-hidden>{on&&<Check size={14}/>}</span></CommandItem>})}</CommandGroup></CommandList></Command></PopoverContent></Popover>{chosen.length>0&&<ul className="report-assistant-list"><AnimatePresence initial={false}>{chosen.map(member=><motion.li key={member.id} layout initial={{opacity:0,scale:.92}} animate={{opacity:1,scale:1}} exit={{opacity:0,scale:.92}} transition={{duration:.16}}><span className="report-member-avatar" aria-hidden>{initials(member.name)}</span><span>{member.name}</span><button type="button" aria-label={`Hapus ${member.name}`} onClick={()=>toggle(member.id)}><X size={13}/></button></motion.li>)}</AnimatePresence></ul>}</div></>}</LocalizedView>;
}
export const narrativeFields=new Set(['Anesthetic Medications','Supportive Medications','Anamnesis','Physical Examination','Radiology Examination','Anesthesia','Preoperative Preparation','Operative Procedure','Postoperative Management','Preoperative Status','Postoperative Status','Follow Up Care','Status']);
