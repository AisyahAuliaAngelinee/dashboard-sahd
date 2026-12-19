'use client';
import {useEffect, useRef, useState} from 'react';
import {motion} from 'framer-motion';
import {CalendarIcon, Clock} from 'lucide-react';
import {autoUpdate, flip, offset, shift, size, useDismiss, useFloating, useInteractions} from '@floating-ui/react';
import {Calendar} from '@/components/ui/calendar';
import {Button} from '@/components/ui/button';
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/popover';
import {Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';

const pad = (n: number) => String(n).padStart(2, '0');
const parseIso = (value: string) => {
	const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
	return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : undefined;
};
const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** The popover body fades and slides in (framer-motion) for every date picker. */
export function PickerMotion({children}: {children: React.ReactNode}) {
	return (
		<motion.div initial={{opacity: 0, y: -6, scale: 0.98}} animate={{opacity: 1, y: 0, scale: 1}} transition={{duration: 0.16, ease: 'easeOut'}}>
			{children}
		</motion.div>
	);
}

/**
 * The "inline" pickers used inside modal dialogs: the panel floats under its trigger like a select
 * instead of pushing the form down. It is not portaled (a modal dialog blocks clicks outside itself),
 * and it uses fixed positioning so the dialog's scroll area does not clip it.
 */
function useDialogPicker(open: boolean, setOpen: (open: boolean) => void) {
	const {refs, floatingStyles, context} = useFloating({
		open,
		onOpenChange: setOpen,
		strategy: 'fixed',
		placement: 'bottom-start',
		transform: false,
		whileElementsMounted: autoUpdate,
		middleware: [
			offset(6),
			flip({padding: 12}),
			shift({padding: 12}),
			size({
				padding: 12,
				apply({availableHeight, rects, elements}) {
					elements.floating.style.maxHeight = `${Math.max(200, Math.floor(availableHeight))}px`;
					elements.floating.style.minWidth = `${Math.round(rects.reference.width)}px`;
				},
			}),
		],
	});
	const {getReferenceProps, getFloatingProps} = useInteractions([useDismiss(context)]);
	return {refs, floatingStyles, getReferenceProps, getFloatingProps};
}

function DialogPickerPanel({open, picker, className, panelRef, children}: {open: boolean; picker: ReturnType<typeof useDialogPicker>; className: string; panelRef?: React.Ref<HTMLDivElement>; children: React.ReactNode}) {
	if (!open) return null;
	return (
		<div ref={picker.refs.setFloating} style={picker.floatingStyles} className="picker-floating" {...picker.getFloatingProps()}>
			<motion.div ref={panelRef} className={`picker-inline-panel ${className}`} initial={{opacity: 0, y: -4}} animate={{opacity: 1, y: 0}} transition={{duration: 0.14, ease: 'easeOut'}}>
				{children}
			</motion.div>
		</div>
	);
}

/**
 * A single date as YYYY-MM-DD (the format of a native date input), picked from the shadcn calendar.
 * `name` adds a hidden input so it also works inside a plain HTML form.
 */
export function DateField({
	value,
	onChange,
	label,
	name,
	min,
	max,
	required,
	placeholder = 'Pilih tanggal',
	className = '',
	inline = false,
}: {
	/** Expands the calendar inside the page instead of a floating popover (for use inside modal dialogs). */
	inline?: boolean;
	value: string;
	onChange: (value: string) => void;
	label: string;
	name?: string;
	min?: string;
	max?: string;
	required?: boolean;
	placeholder?: string;
	className?: string;
}) {
	const [open, setOpen] = useState(false);
	const picker = useDialogPicker(open, setOpen);
	const date = parseIso(value);
	const from = min ? parseIso(min) : undefined,
		to = max ? parseIso(max) : undefined;
	const disabled = [...(from ? [{before: from}] : []), ...(to ? [{after: to}] : [])];
	const calendar = (
		<Calendar
			mode="single"
			selected={date}
			defaultMonth={date || from}
			onSelect={d => {
				if (!d) return;
				onChange(toIso(d));
				setOpen(false);
			}}
			captionLayout="dropdown"
			startMonth={new Date(1900, 0)}
			endMonth={new Date(2100, 11)}
			disabled={disabled.length ? disabled : undefined}
		/>
	);
	const text = date ? date.toLocaleDateString('en-GB', {day: '2-digit', month: 'short', year: 'numeric'}) : placeholder;
	if (inline)
		return (
			<div className="picker-inline" ref={picker.refs.setReference} {...picker.getReferenceProps()}>
				<Button type="button" variant="outline" className={`report-date-trigger date-field-trigger ${className}`} data-empty={!value} aria-label={label} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}>
					<CalendarIcon size={16} />
					<span>{text}</span>
				</Button>
				<DialogPickerPanel open={open} picker={picker} className="report-calendar-popup">
					{calendar}
				</DialogPickerPanel>
				{name && <input type="hidden" name={name} value={value} required={required} />}
			</div>
		);
	return (
		<>
			<Popover open={open} onOpenChange={setOpen}>
				<PopoverTrigger render={<Button type="button" variant="outline" className={`report-date-trigger date-field-trigger ${className}`} data-empty={!value} />} aria-label={label}>
					<CalendarIcon size={16} />
					<span>{text}</span>
				</PopoverTrigger>
				<PopoverContent className="report-calendar-popup date-field-popup w-auto p-0" align="start">
					<PickerMotion>{calendar}</PickerMotion>
				</PopoverContent>
			</Popover>
			{name && <input type="hidden" name={name} value={value} required={required} />}
		</>
	);
}

/** Hours and minutes (and optionally seconds) from shadcn selects; the value is HH:MM or HH:MM:SS. */
export function TimeField({value, onChange, label, name, seconds = false, inline = false}: {value: string; onChange: (value: string) => void; label: string; name?: string; seconds?: boolean; inline?: boolean}) {
	const [h = '', m = '', s = '00'] = value.split(':');
	if (inline) return <InlineTime value={value} onChange={onChange} label={label} name={name} />;
	const parts: [string, string, number, (v: string) => string][] = [
		['Jam', h, 24, v => [v, m || '00', ...(seconds ? [s] : [])].join(':')],
		['Menit', m, 60, v => [h || '00', v, ...(seconds ? [s] : [])].join(':')],
		...(seconds ? ([['Detik', s, 60, (v: string) => [h || '00', m || '00', v].join(':')]] as [string, string, number, (v: string) => string][]) : []),
	];
	return (
		<div className="time-field" role="group" aria-label={label}>
			<Clock size={16} className="time-field-icon" aria-hidden />
			{parts.map(([unit, current, count, build], i) => {
				const items = Array.from({length: count}, (_, n) => ({value: pad(n), label: pad(n)}));
				return (
					<span key={unit} className="time-field-part">
						{i > 0 && <span className="time-field-sep">:</span>}
						<Select items={items} value={current || null} onValueChange={v => v && onChange(build(v))}>
							<SelectTrigger aria-label={`${unit} ${label}`} className="time-field-trigger">
								<SelectValue placeholder="--" />
							</SelectTrigger>
							<SelectContent alignItemWithTrigger={false} align="start" className="report-select-popup time-field-popup">
								<SelectGroup>
									{items.map(item => (
										<SelectItem key={item.value} value={item.value}>
											{item.label}
										</SelectItem>
									))}
								</SelectGroup>
							</SelectContent>
						</Select>
					</span>
				);
			})}
			{name && <input type="hidden" name={name} value={h && m ? `${h}:${m}` : ''} />}
		</div>
	);
}

/** Hour and minute columns that expand inside the page (for modal dialogs, where popovers cannot open). */
function InlineTime({value, onChange, label, name}: {value: string; onChange: (value: string) => void; label: string; name?: string}) {
	const [open, setOpen] = useState(false);
	const picker = useDialogPicker(open, setOpen);
	const [h = '', m = ''] = value.split(':');
	const panel = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (open) panel.current?.querySelectorAll<HTMLElement>('[aria-pressed="true"]').forEach(el => el.scrollIntoView({block: 'nearest'}));
	}, [open, h, m]);
	const column = (unit: string, count: number, current: string, build: (v: string) => string) => (
		<div className="time-inline-column" role="group" aria-label={unit}>
			{Array.from({length: count}, (_, n) => pad(n)).map(v => (
				<button key={v} type="button" aria-pressed={current === v} onClick={() => onChange(build(v))}>
					{v}
				</button>
			))}
		</div>
	);
	return (
		<div className="picker-inline" ref={picker.refs.setReference} {...picker.getReferenceProps()}>
			<Button type="button" variant="outline" className="report-date-trigger date-field-trigger" data-empty={!value} aria-label={label} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}>
				<Clock size={16} />
				<span>{h && m ? `${h}:${m}` : '--:--'}</span>
			</Button>
			<DialogPickerPanel open={open} picker={picker} className="time-inline" panelRef={panel}>
				{column('Jam', 24, h, v => `${v}:${m || '00'}`)}
				<span className="time-field-sep">:</span>
				{column('Menit', 60, m, v => `${h || '00'}:${v}`)}
			</DialogPickerPanel>
			{name && <input type="hidden" name={name} value={h && m ? `${h}:${m}` : ''} />}
		</div>
	);
}
