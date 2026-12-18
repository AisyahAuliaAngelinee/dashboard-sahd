'use client';
import {useEffect, useRef, useState} from 'react';
import {AnimatePresence, motion} from 'framer-motion';
import {CalendarIcon, Clock} from 'lucide-react';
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
			<div className="picker-inline">
				<Button type="button" variant="outline" className={`report-date-trigger date-field-trigger ${className}`} data-empty={!value} aria-label={label} aria-expanded={open} onClick={() => setOpen(o => !o)}>
					<CalendarIcon size={16} />
					<span>{text}</span>
				</Button>
				<AnimatePresence initial={false}>
					{open && (
						<motion.div key="calendar" className="picker-inline-panel report-calendar-popup" initial={{opacity: 0, height: 0}} animate={{opacity: 1, height: 'auto'}} exit={{opacity: 0, height: 0}} transition={{duration: 0.2}}>
							{calendar}
						</motion.div>
					)}
				</AnimatePresence>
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
		<div className="picker-inline">
			<Button type="button" variant="outline" className="report-date-trigger date-field-trigger" data-empty={!value} aria-label={label} aria-expanded={open} onClick={() => setOpen(o => !o)}>
				<Clock size={16} />
				<span>{h && m ? `${h}:${m}` : '--:--'}</span>
			</Button>
			<AnimatePresence initial={false}>
				{open && (
					<motion.div key="time" ref={panel} className="picker-inline-panel time-inline" initial={{opacity: 0, height: 0}} animate={{opacity: 1, height: 'auto'}} exit={{opacity: 0, height: 0}} transition={{duration: 0.2}}>
						{column('Jam', 24, h, v => `${v}:${m || '00'}`)}
						<span className="time-field-sep">:</span>
						{column('Menit', 60, m, v => `${h || '00'}:${v}`)}
					</motion.div>
				)}
			</AnimatePresence>
			{name && <input type="hidden" name={name} value={h && m ? `${h}:${m}` : ''} />}
		</div>
	);
}
