'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import ConsultationChat from './consultation-chat';
import {usePortal} from './provider';
import {usePreferences} from './preferences';
import {PaginatedTable} from './paginated-table';
type Request={id:string;name:string;specialty:string;appointment_date:string;appointment_time:string;discord_id:string;complaint:string;created_at:string};
export default function Consultations({detailId}:{detailId?:string}){
 const {mode,notices}=usePortal(),{language}=usePreferences(),id=language==='id';
 const [rows,setRows]=useState<Request[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{let active=true;setLoading(true);setError('');if(mode==='demo'){setRows([]);setLoading(false);return}fetch('/api/consultations').then(async r=>{const b=await r.json();if(!r.ok)throw Error(b.error);if(active)setRows(b.consultations)}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[mode,notices]);
 const detail=rows.find(r=>r.id===detailId);
 return <div className="consultation-page"><p className="label">CIVILIAN CONSULTATION</p><div className="consultation-heading"><h1>{id?'Konsultasi Civilian':'Civilian Consultations'}</h1></div><p className="muted">{id?'Permintaan dari formulir publik. Buka detail untuk chat privat dan konfirmasi jadwal.':'Requests from the public form. Open a request to chat privately and confirm the appointment.'}</p>{loading?<p role="status">{id?'Memuat…':'Loading…'}</p>:error?<p role="alert">{error}</p>:detailId?<section className="panel mt-6">{detail?<><h2>{detail.name}</h2><dl className="consultation-fields mt-6">{[[id?'Nama IC':'IC Name',detail.name],[id?'Jenis spesialis':'Specialty',detail.specialty],[id?'Tanggal & jam':'Date & time',`${detail.appointment_date} ${detail.appointment_time.slice(0,5)} WIB`],['Discord ID',detail.discord_id],[id?'Keluhan':'Complaint',detail.complaint]].map(([label,value])=><div key={label}><dt className="muted">{label}</dt><dd className="mt-2 whitespace-pre-wrap" data-no-translate>{value}</dd></div>)}</dl><ConsultationChat id={detail.id}/></>:<p>{id?'Konsultasi tidak ditemukan atau akses tidak tersedia.':'Consultation unavailable or access denied.'}</p>}</section>:<section className="panel mt-6"><div className="overflow-auto"><PaginatedTable className="data-table"><thead><tr><th>{id?'Nama IC':'IC Name'}</th><th>{id?'Spesialis':'Specialty'}</th><th>{id?'Jadwal':'Schedule'}</th><th>Discord ID</th><th>Detail</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td data-no-translate>{r.name}</td><td>{r.specialty}</td><td>{r.appointment_date} {r.appointment_time.slice(0,5)} WIB</td><td>{r.discord_id}</td><td><Link href={`/consultations/${r.id}`}>{id?'Lihat':'View'}</Link></td></tr>)}{!rows.length&&<tr><td colSpan={5}>{id?'Belum ada konsultasi.':'No consultations yet.'}</td></tr>}</tbody></PaginatedTable></div></section>}</div>
}
