export const consultationSpecialties = ['General Practitioner','Neurosurgery','Psychiatry','Traumatology','Forensic Medicine','Anesthesiology'] as const;
export type CivilianConsultationInput={name:string;specialty:string;date:string;time:string;discordUsername:string;complaint:string};
export function validateCivilianConsultation(value:unknown, now=new Date()):string|null {
 if(!value||typeof value!=='object')return 'Periksa formulir konsultasi.';
 const v=value as CivilianConsultationInput;
 if(!['name','specialty','date','time','discordUsername','complaint'].every(k=>typeof v[k as keyof CivilianConsultationInput]==='string'))return 'Lengkapi semua field.';
 if(!v.name.trim()||v.name.trim().length>100)return 'Nama IC wajib diisi, maksimal 100 karakter.';
 if(!consultationSpecialties.some(s=>s===v.specialty))return 'Pilih jenis spesialis yang tersedia.';
 if(!/^(?!.*\.\.)[a-z0-9_.]{2,32}$/.test(v.discordUsername.trim()))return 'Masukkan username Discord yang valid (2–32 huruf kecil, angka, titik, atau garis bawah).';
 if(!v.complaint.trim()||v.complaint.trim().length>5000)return 'Keluhan wajib diisi, maksimal 5000 karakter.';
 if(!/^\d{4}-\d{2}-\d{2}$/.test(v.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time))return 'Tanggal atau jam tidak valid.';
 const day=new Date(v.date+'T00:00:00Z');
 if(Number.isNaN(day.getTime())||day.toISOString().slice(0,10)!==v.date)return 'Tanggal tidak valid.';
 const appointment=new Date(`${v.date}T${v.time}:00+07:00`).getTime();
 if(appointment<=now.getTime()||appointment>now.getTime()+366*86400000)return 'Pilih jadwal mendatang, maksimal satu tahun dari sekarang (WIB).';
 return null;
}

export const specialtyLabel=(value:string,language:'id'|'en'='en')=>({
 'General Practitioner':language==='id'?'General Practitioner (Dokter umum)':'General Practitioner',
 Neurosurgery:'NeuroSurgery Specialist',Psychiatry:'Psychiatry Specialist',Traumatology:'Traumatology Specialist',
 'Forensic Medicine':'Forensic Medicine Specialist',Anesthesiology:'Anesthesiology Specialist'
}[value]||value);
