'use client';
import {motion} from 'framer-motion';
import {Dices, HeartPulse} from 'lucide-react';
import {Button} from '@/components/animate-ui/components/buttons/button';
import {VITAL_KEYS, type VitalPhase} from '@/lib/medical-report';

const LABELS: Record<(typeof VITAL_KEYS)[number], [string, string, string]> = {
	BP: ['Blood Pressure (BP)', 'mmHg', '120/80'],
	HR: ['Heart Rate (HR)', 'x/menit', '80'],
	RR: ['Respiratory Rate (RR)', 'x/menit', '18'],
	Temperature: ['Temperature', '°C', '36.8'],
	'SpO₂': ['SpO₂', '%', '98'],
	GCS: ['Glasgow Coma Scale (GCS)', '', '15'],
};
const PHASES: {phase: VitalPhase; title: string; status: string}[] = [
	{phase: 'Before Surgery', title: 'Vital Sign Before Surgery', status: 'Preoperative Status'},
	{phase: 'After Surgery', title: 'Vital Sign After Surgery', status: 'Postoperative Status'},
];

/** Monitoring section of the Surgery form: before/after surgery vital signs, each with a case-aware random button. */
export function VitalSignFields({fields, onField, onRandom, disabled}: {fields: Record<string, string>; onField: (key: string, value: string) => void; onRandom: (phase: VitalPhase) => void; disabled?: boolean}) {
	return (
		<div className="vital-phases">
			{PHASES.map(({phase, title, status}) => (
				<div className="vital-phase" key={phase} data-phase={phase === 'Before Surgery' ? 'before' : 'after'}>
					<div className="vital-phase-head">
						<h3>
							<HeartPulse size={16} />
							{title}
						</h3>
						<motion.span whileTap={{rotate: 180, scale: 0.9}} transition={{type: 'spring', stiffness: 400, damping: 18}}>
							<Button type="button" variant="outline" size="icon-sm" disabled={disabled} title={`Random TTV ${phase} (sesuai kasus)`} aria-label={`Random TTV ${phase}`} onClick={() => onRandom(phase)}>
								<Dices size={16} />
							</Button>
						</motion.span>
					</div>
					<div className="report-fields vital-fields">
						{VITAL_KEYS.map(key => {
							const name = `${phase} — ${key}`;
							const [label, unit, placeholder] = LABELS[key];
							return (
								<label key={name}>
									{label}
									<span className="vital-input">
										<input aria-label={name} placeholder={placeholder} value={fields[name] || ''} onChange={e => onField(name, e.target.value)} />
										{unit && <small>{unit}</small>}
									</span>
								</label>
							);
						})}
						<label className="report-wide">
							{status}
							<input aria-label={status} value={fields[status] || ''} onChange={e => onField(status, e.target.value)} />
						</label>
					</div>
				</div>
			))}
		</div>
	);
}
