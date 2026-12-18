'use client';
import {AnimatePresence, motion} from 'framer-motion';
import {GlideGroup,GlidePill} from '@/components/portal/glide-pill';
import {Plus, Trash2} from 'lucide-react';
import {Button} from '@/components/ui/button';

export type NoteValue = {paymentStatus?: 'paid' | 'unpaid'; paymentMethod?: 'cash' | 'bank'; notes?: string[]};

/** Unpaid/Paid toggle; when paid, a Cash/Bank toggle slides in next to it. */
export function PaymentToggle({value, onChange}: {value: NoteValue; onChange: (patch: NoteValue) => void}) {
	const paid = value.paymentStatus === 'paid';
	return (
		<GlideGroup>
		<div className="payment-toggle-row">
			<div className="report-payment-toggle" role="group" aria-label="Status payment">
				{(['unpaid', 'paid'] as const).map(status => (
					<button
						key={status}
						type="button"
						className={`payment-${status}`}
						aria-pressed={(value.paymentStatus || 'unpaid') === status}
						onClick={() => onChange({paymentStatus: status, paymentMethod: value.paymentMethod || 'cash'})}>
						<GlidePill active={(value.paymentStatus || 'unpaid') === status} />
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
							<button key={method} type="button" aria-pressed={(value.paymentMethod || 'cash') === method} onClick={() => onChange({paymentMethod: method})}>
								<GlidePill active={(value.paymentMethod || 'cash') === method} layoutId="glide-method" />
{method === 'cash' ? 'Cash' : 'Bank'}
							</button>
						))}
					</motion.div>
				)}
			</AnimatePresence>
		</div>
		</GlideGroup>
	);
}

/** Note as points: the payment point, then any number of extra points. */
export function ReportNotes({value, onChange, max = 20, title = 'Note'}: {value: NoteValue; onChange: (patch: NoteValue) => void; max?: number; title?: string}) {
	const notes = value.notes || [];
	return (
		<div className="plastic-notes report-notes">
			<div className="plastic-section-head">
				<div>
					<h3>{title}</h3>
					<p className="muted text-xs">Setiap poin tampil sebagai daftar pada report.</p>
				</div>
			</div>
			<div className="plastic-note-point">
				<span className="plastic-note-bullet" aria-hidden />
				<span className="plastic-note-label">Payment</span>
				<PaymentToggle value={value} onChange={onChange} />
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
							aria-label={`Note point ${index + 2}`}
							placeholder="Tulis poin catatan"
							maxLength={500}
							value={note}
							onChange={e => onChange({notes: notes.map((n, i) => (i === index ? e.target.value : n))})}
							autoFocus={!note}
						/>
						<Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove note point ${index + 2}`} onClick={() => onChange({notes: notes.filter((_, i) => i !== index)})}>
							<Trash2 size={14} />
						</Button>
					</motion.div>
				))}
			</AnimatePresence>
			<Button type="button" variant="ghost" size="sm" className="plastic-add-note" disabled={notes.length >= max} onClick={() => onChange({notes: [...notes, '']})}>
				<Plus size={14} />
				Add point
			</Button>
		</div>
	);
}
