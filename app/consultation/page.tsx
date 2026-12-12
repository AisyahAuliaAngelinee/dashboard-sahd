import {SiteHeader,SiteFooter} from '../site-chrome';
import CivilianConsultationForm from './public-form';
export const metadata={title:'Civilian Consultation — SAHD'};
export default function Page(){return <><SiteHeader/><main className="public-consultation"><p className="eyebrow">SAHD · CIVILIAN CONSULTATION</p><h1>Ajukan konsultasi</h1><p>Isi data karakter Anda dan pilih jenis spesialis. Tidak perlu login. Jadwal menggunakan WIB (GMT+7) dan akan dikonfirmasi oleh dokter melalui chat privat. Khusus GTA Roleplay.</p><CivilianConsultationForm/></main><SiteFooter/></>}
