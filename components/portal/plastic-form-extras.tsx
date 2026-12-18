'use client';
import {AnimatePresence, motion} from 'framer-motion';
import {GlideGroup,GlidePill} from '@/components/portal/glide-pill';
import {Dices, Plus, Trash2, UserRoundPlus} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Switch} from '@/components/ui/switch';
import {MAX_PLASTIC_NOTES, NEW_CITIZEN_PAYMENT, randomPlasticVitals, type PlasticDraft} from '@/lib/plastic-report';

type Update = (patch: Partial<PlasticDraft>) => void;

/** "Vital Sign Condition" heading with a button that fills random healthy vitals and a blood type. */
export function PlasticVitalsHeader({onChange}: {onChange: Update}) {
	return (
		<div className="plastic-section-head">
			<div>
				<h3>Vital Sign Condition</h3>
				<p className="muted text-xs">Isi manual atau gunakan TTV acak dalam rentang normal.</p>
			</div>
			<Button type="button" variant="outline" size="sm" onClick={() => onChange(randomPlasticVitals())}>
				<Dices size={15} />
				Random TTV & Blood Type
			</Button>
		</div>
	);
}

/** Toggle for a patient's first visit (new player). */
export function PlasticNewPlayer({value, onChange}: {value: boolean; onChange: Update}) {
	return (
		<div className="plastic-toggle">
			<span className="plastic-toggle-icon" aria-hidden>
				<UserRoundPlus size={16} />
			</span>
			<span className="plastic-toggle-text">
				<b id="plastic-new-player">New Player</b>
				<small className="muted">{value ? 'Pasien baru (kunjungan pertama).' : 'Pasien lama.'}</small>
			</span>
			<Switch aria-labelledby="plastic-new-player" checked={value} onCheckedChange={checked => onChange({newPlayer: checked})} />
		</div>
	);
}

/** Note as points: insurance days, payment status and method, then any number of extra points. */
export function PlasticNotes({draft, onChange}: {draft: PlasticDraft; onChange: Update}) {
	const notes = draft.notes || [];
	const paid = draft.paymentStatus === 'paid';
	const setNote = (index: number, value: string) => onChange({notes: notes.map((n, i) => (i === index ? value : n))});
	return (
		<div className="plastic-notes">
			<div className="plastic-section-head">
				<div>
					<h3>Note</h3>
					<p className="muted text-xs">Setiap poin tampil sebagai daftar pada report.</p>
				</div>
			</div>
			<div className="plastic-note-point">
				<span className="plastic-note-bullet" aria-hidden />
				<label htmlFor="plastic-insurance">Insurance</label>
				<input
					id="plastic-insurance"
					inputMode="numeric"
					maxLength={3}
					value={draft.insuranceDays ?? ''}
					onChange={e => onChange({insuranceDays: e.target.value.replace(/\D/g, '').slice(0, 3)})}
				/>
				<span className="muted">{draft.insuranceDays?.trim() === '1' ? 'Day' : 'Days'}</span>
			</div>
			<div className="plastic-note-point">
				<span className="plastic-note-bullet" aria-hidden />
				<span className="plastic-note-label">Payment</span>
				{draft.newPlayer ? (
					<span className="payment-badge free plastic-free-payment" title="New Player aktif: payment tercatat gratis">{NEW_CITIZEN_PAYMENT}</span>
				) : (
				<GlideGroup>
				<div className="report-payment-toggle" role="group" aria-label="Status payment">
					{(['unpaid', 'paid'] as const).map(status => (
						<button
							key={status}
							type="button"
							className={`payment-${status}`}
							aria-pressed={(draft.paymentStatus || 'unpaid') === status}
							onClick={() => onChange({paymentStatus: status, paymentMethod: draft.paymentMethod || 'cash'})}>
							<GlidePill active={(draft.paymentStatus || 'unpaid') === status} />
{status === 'paid' ? 'Paid' : 'Unpaid'}
						</button>
					))}
				</div>
				<AnimatePresence initial={false}>
					{paid && (
						<motion.div
							key="method"
							className="plastic-method"
							role="group"
							aria-label="Payment method"
							initial={{opacity: 0, x: -6}}
							animate={{opacity: 1, x: 0}}
							exit={{opacity: 0, x: -6}}
							transition={{duration: 0.18}}>
							{(['cash', 'bank'] as const).map(method => (
								<button
									key={method}
									type="button"
									aria-pressed={(draft.paymentMethod || 'cash') === method}
									onClick={() => onChange({paymentMethod: method})}>
									<GlidePill active={(draft.paymentMethod || 'cash') === method} layoutId="glide-method" />
{method === 'cash' ? 'Cash' : 'Bank'}
								</button>
							))}
						</motion.div>
					)}
				</AnimatePresence>
				</GlideGroup>
				)}
			</div>
			<AnimatePresence initial={false}>
				{notes.map((note, index) => (
					<motion.div
						key={index}
						className="plastic-note-point"
						layout
						initial={{opacity: 0, height: 0}}
						animate={{opacity: 1, height: 'auto'}}
						exit={{opacity: 0, height: 0}}
						transition={{duration: 0.18}}>
						<span className="plastic-note-bullet" aria-hidden />
						<input
							aria-label={`Note point ${index + 3}`}
							placeholder="Tulis poin catatan"
							maxLength={500}
							value={note}
							onChange={e => setNote(index, e.target.value)}
							autoFocus={!note}
						/>
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							aria-label={`Remove note point ${index + 3}`}
							onClick={() => onChange({notes: notes.filter((_, i) => i !== index)})}>
							<Trash2 size={14} />
						</Button>
					</motion.div>
				))}
			</AnimatePresence>
			<Button
				type="button"
				variant="ghost"
				size="sm"
				className="plastic-add-note"
				disabled={notes.length >= MAX_PLASTIC_NOTES}
				onClick={() => onChange({notes: [...notes, '']})}>
				<Plus size={14} />
				Add point
			</Button>
		</div>
	);
}
