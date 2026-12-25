'use client';
import {useMemo} from 'react';
import {FileSignature} from 'lucide-react';
import {useRecords} from '@/lib/use-records';
import {ReportSelect} from './report-fields';
import type {ConsentRow} from '@/lib/consent-list';

/**
 * Picks a saved patient consent for a Surgery report; the patient's name, date of birth, gender,
 * contact and age are then taken from it.
 */
export function ConsentAutofill({patientName, onPick}: {patientName: string; onPick: (row: ConsentRow) => void}) {
	const {rows: consents, error} = useRecords<ConsentRow>('consents');
	const rows = useMemo(() => consents.filter(c => !c.deleted_at).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')), [consents]);
	const normalize = (v: string) => v.trim().replace(/\s+/g, ' ').toLocaleLowerCase('en');
	const current = rows.find(r => normalize(r.data.patientName) === normalize(patientName))?.id || '';
	return (
		<div className="consent-autofill">
			<span className="consent-autofill-icon" aria-hidden>
				<FileSignature size={16} />
			</span>
			<div className="consent-autofill-text">
				<b>Patient Consent</b>
				<small className="muted">{error || (rows.length ? 'Pilih consent untuk mengisi data pasien otomatis.' : 'Belum ada patient consent tersimpan.')}</small>
			</div>
			<ReportSelect
				label="Ambil data dari patient consent"
				className="consent-autofill-select"
				placeholder="Pilih consent"
				value={current}
				onChange={id => {
					const row = rows.find(r => r.id === id);
					if (row) onPick(row);
				}}
				items={rows.map(r => ({value: r.id, label: `${r.data.patientName}${r.data.dob ? ` · ${r.data.dob}` : ''}`}))}
			/>
		</div>
	);
}
