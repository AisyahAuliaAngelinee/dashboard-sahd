'use client';
import {useEffect, useMemo, useState} from 'react';
import {ExternalLink, FilePlus2, FileSignature, Search} from 'lucide-react';
import {useFeedbackState} from '@/components/runtime/feedback-toast';
import {LocalizedView} from '@/components/portal/localized-view';
import {Button} from '@/components/animate-ui/components/buttons/button';
import {Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle} from '@/components/ui/dialog';
import {AttachmentGallery} from './attachment-gallery';
import ConsentImagePreview from './consent-image-preview';
import {InlineAlert} from './inline-alert';
import {ListSkeleton, SkeletonHandoff} from './skeleton-handoff';
import {usePortal} from './provider';
import {matchingConsentLinks} from '@/lib/report-consent';
import type {ConsentRow} from '@/lib/consent-list';
import type {MedicalDraft, ConsentLink} from '@/lib/medical-report';

const linkOf = (row: ConsentRow): ConsentLink => ({id: row.id, token: row.share_token, name: row.data.patientName});
const dateOf = (row?: ConsentRow) => (row?.created_at ? new Date(row.created_at).toLocaleDateString('id-ID', {day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta'}) : row?.data.date || '');

/**
 * Patient consents linked to a surgery report. Consents matching the patient name are linked automatically
 * until the user removes or adds one by hand; after that the list is kept as the user left it.
 */
export default function ReportConsentLinks({draft, onChange, readOnly = false}: {draft: MedicalDraft; onChange: (links: ConsentLink[], manual?: boolean) => void; readOnly?: boolean}) {
	const {mode, profile} = usePortal();
	const [rows, setRows] = useState<ConsentRow[]>([]),
		[message, setMessage] = useFeedbackState('', 'error'),
		[loaded, setLoaded] = useState(false),
		[preview, setPreview] = useState<ConsentRow | null>(null),
		[picking, setPicking] = useState(false),
		[query, setQuery] = useState('');

	useEffect(() => {
		let active = true;
		setLoaded(false);
		setMessage('');
		async function load() {
			try {
				let consents: ConsentRow[];
				if (mode === 'demo') {
					await new Promise(r => setTimeout(r, 350));
					consents = JSON.parse(localStorage.getItem(`sahd-consents:${profile.id}`) || '[]');
				} else {
					const r = await fetch('/api/consents');
					const d = await r.json();
					if (!r.ok) throw Error(d.error);
					consents = d.consents;
				}
				if (active) setRows(consents);
			} catch (e) {
				if (active) setMessage(e instanceof Error ? e.message : 'Consent tidak dapat dimuat.');
			} finally {
				if (active) setLoaded(true);
			}
		}
		void load();
		return () => {
			active = false;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [mode, profile.id]);

	const matched = useMemo(() => matchingConsentLinks(draft.fields['Patient Name'] || '', rows), [draft.fields, rows]);
	useEffect(() => {
		if (readOnly || !loaded || message || draft.consentManual) return;
		if (JSON.stringify(draft.consentLinks || []) !== JSON.stringify(matched)) onChange(matched);
	}, [readOnly, loaded, message, matched, draft.consentLinks, draft.consentManual, onChange]);

	const links = draft.consentLinks || [];
	const byId = useMemo(() => new Map(rows.map(r => [r.id, r])), [rows]);
	const available = useMemo(() => {
		const q = query.trim().toLocaleLowerCase('id');
		const linked = new Set(links.map(l => l.id));
		return rows
			.filter(r => !r.deleted_at && !linked.has(r.id))
			.filter(r => !q || r.data.patientName.toLocaleLowerCase('id').includes(q) || (r.created_by_name || '').toLocaleLowerCase('id').includes(q))
			.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
	}, [rows, links, query]);

	function add(row: ConsentRow) {
		onChange([...links, linkOf(row)], true);
		setPicking(false);
		setQuery('');
		setMessage('');
	}

	return (
		<LocalizedView>
			<div className="report-consent-links">
				<div className="report-consent-head">
					<h2>
						<FileSignature size={17} />
						Patient Consent
					</h2>
					{!readOnly && (
						<Button type="button" variant="outline" size="sm" disabled={!loaded || !!message} onClick={() => setPicking(true)}>
							<FilePlus2 size={15} />
							Tambah consent
						</Button>
					)}
				</div>
				<InlineAlert message={message} />
				<SkeletonHandoff loading={!loaded} skeleton={<ListSkeleton rows={1} />}>
					{links.length ? (
						<AttachmentGallery
							items={links.map((link, index) => {
								const row = byId.get(link.id);
								return {
									id: link.id,
									kind: 'file' as const,
									name: `${link.name}${links.length > 1 ? ` (${index + 1})` : ''}`,
									url: `/share/consent/${link.token}`,
									meta: row ? `Consent · ${dateOf(row)}` : 'Consent',
									thumb: (
										<span className="consent-tile-thumb">
											<FileSignature size={24} />
											<b>Consent</b>
										</span>
									),
									onOpen: row ? () => setPreview(row) : () => window.open(`/share/consent/${link.token}`, '_blank', 'noopener'),
									removeLabel: `Hapus consent ${link.name}`,
								};
							})}
							onRemove={readOnly ? undefined : id => onChange(links.filter(l => l.id !== id), true)}
						/>
					) : (
						<p className="muted text-xs">
							{draft.consentManual
								? 'Belum ada consent terpilih. Gunakan Tambah consent untuk memilih.'
								: draft.fields['Patient Name']?.trim()
									? 'Belum ada consent dengan nama pasien yang sesuai.'
									: 'Isi Patient Name untuk menampilkan consent.'}
						</p>
					)}
				</SkeletonHandoff>
			</div>

			<Dialog open={picking} onOpenChange={setPicking}>
				<DialogContent className="portal consent-picker-dialog">
					<DialogHeader>
						<DialogTitle>Pilih Patient Consent</DialogTitle>
						<DialogDescription>Consent yang dipilih ditautkan ke report dan dimuat pada output.</DialogDescription>
					</DialogHeader>
					<label className="table-search consent-picker-search">
						<Search size={16} />
						<input autoFocus placeholder="Cari nama pasien atau pembuat…" value={query} onChange={e => setQuery(e.target.value)} />
					</label>
					<ul className="consent-picker-list">
						{available.length ? (
							available.map(row => (
								<li key={row.id}>
									<button type="button" onClick={() => add(row)}>
										<span className="consent-picker-avatar" aria-hidden>
											<FileSignature size={16} />
										</span>
										<span className="consent-picker-text">
											<b data-no-translate>{row.data.patientName}</b>
											<small>
												{dateOf(row)}
												{row.created_by_name ? ` · ${row.created_by_name}` : ''}
											</small>
										</span>
										<FilePlus2 size={16} className="consent-picker-add" />
									</button>
								</li>
							))
						) : (
							<li className="muted text-xs consent-picker-empty">{rows.length ? 'Tidak ada consent lain yang sesuai.' : 'Belum ada patient consent.'}</li>
						)}
					</ul>
				</DialogContent>
			</Dialog>

			<Dialog open={!!preview} onOpenChange={open => !open && setPreview(null)}>
				<DialogContent className="portal consent-preview-dialog">
					<DialogHeader className="consent-preview-head">
						<DialogTitle>Patient Consent — {preview?.data.patientName}</DialogTitle>
						<DialogDescription>{dateOf(preview || undefined)}</DialogDescription>
						{preview && (
							<Button asChild variant="outline" size="sm">
								<a href={`/share/consent/${preview.share_token}`} target="_blank" rel="noreferrer">
									<ExternalLink size={15} />
									Open in new tab
								</a>
							</Button>
						)}
					</DialogHeader>
					<div className="consent-preview-body">{preview && <ConsentImagePreview data={preview.data} />}</div>
				</DialogContent>
			</Dialog>
		</LocalizedView>
	);
}
