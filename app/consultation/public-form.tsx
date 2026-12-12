'use client';
import {useEffect,useRef,useState} from 'react';
import {consultationSpecialties,validateCivilianConsultation,specialtyLabel} from '@/lib/civilian-consultation';
export default function CivilianConsultationForm(){
 const [specialty,setSpecialty]=useState(''),[available,setAvailable]=useState<string[]>([]),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[success,setSuccess]=useState(false);
 const feedback=useRef<HTMLParagraphElement>(null);
 useEffect(()=>{let active=true;fetch('/api/public/consultations').then(async r=>{const b=await r.json();if(!r.ok)throw Error(b.error);if(active){setAvailable(b.specialties)}}).catch(e=>{if(active)setMessage(e.message)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[]);
 async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;const form=e.currentTarget;const input=Object.fromEntries(new FormData(form));const error=validateCivilianConsultation(input);setSuccess(false);if(error){setMessage(error);return}setBusy(true);setMessage('');try{const r=await fetch('/api/public/consultations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});const b=await r.json();if(!r.ok)throw Error(b.error);window.location.assign('/consultation/dashboard#access='+b.accessToken)}catch(e){setMessage(e instanceof Error?e.message:'Koneksi terputus. Silakan coba kembali.')}finally{setBusy(false);requestAnimationFrame(()=>feedback.current?.focus())}}
 return <form onSubmit={submit} aria-busy={busy}>
  <label>Nama IC<input name="name" autoComplete="off" required maxLength={100}/></label>
  <label>Konsul ke siapa<select name="specialty" required disabled={loading||!available.length} value={specialty} onChange={e=>setSpecialty(e.target.value)}><option value="">{loading?'Memuat spesialis…':'Pilih jenis spesialis'}</option>{consultationSpecialties.filter(s=>available.includes(s)).map(s=><option key={s} value={s}>{specialtyLabel(s)}</option>)}</select></label>
  <label>Tanggal (WIB)<input name="date" type="date" required min={new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'})}/></label>
  <label>Jam (WIB)<input name="time" type="time" required/></label>
  <label className="consultation-wide">ID Discord<input name="discordId" inputMode="numeric" pattern="[0-9]{17,20}" required minLength={17} maxLength={20} aria-describedby="discord-id-help"/><small id="discord-id-help">Aktifkan Developer Mode di Discord, buka profil Anda lalu pilih Copy User ID.</small></label>
  <label className="consultation-wide">Keluhan<textarea name="complaint" rows={6} required maxLength={5000}/></label>
  <label className="consultation-trap" aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off"/></label>
  {!loading&&!available.length&&<p className="consultation-feedback">Belum ada dokter spesialis yang tersedia. Silakan hubungi SAHD melalui Discord.</p>}
  {message&&<p ref={feedback} tabIndex={-1} className="consultation-feedback" role={success?'status':'alert'}>{message}</p>}
  <button type="submit" disabled={busy||loading||!available.length}>{busy?'Mengirim…':'Kirim konsultasi'}</button>
 </form>
}
