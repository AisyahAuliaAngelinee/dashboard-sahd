'use client';
import {useId, useRef, useState} from 'react';
import {Link as LinkIcon, Upload} from 'lucide-react';
import {Button} from '@/components/animate-ui/components/buttons/button';
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog';
import {safeAttachmentLink} from '@/lib/fire-attachments';
import {InlineAlert} from '@/components/portal/inline-alert';

/** Keeps an element at the same viewport position while the page re-renders around it (uploads, links). */
export function holdScrollPosition(el: HTMLElement | null, ms = 1600) {
	if (!el || typeof window === 'undefined') return;
	const top = el.getBoundingClientRect().top;
	const until = performance.now() + ms;
	const tick = () => {
		if (!el.isConnected) return;
		const drift = el.getBoundingClientRect().top - top;
		if (Math.abs(drift) > 1) window.scrollBy({top: drift, behavior: 'instant' as ScrollBehavior});
		if (performance.now() < until) requestAnimationFrame(tick);
	};
	requestAnimationFrame(tick);
}

/**
 * Attachment toolbar shared by the reports: an Upload button that opens the file picker and,
 * when links are allowed, an "Add link" button that asks for the link in a dialog.
 */
export function AttachmentActions({
	accept,
	busy = false,
	disabled = false,
	hint,
	uploadLabel = 'Upload attachments',
	onFiles,
	onLink,
	extra,
}: {
	accept: string;
	busy?: boolean;
	disabled?: boolean;
	hint?: string;
	uploadLabel?: string;
	onFiles: (files: File[]) => void | Promise<unknown>;
	onLink?: (link: {name: string; url: string}) => void;
	/** Extra (icon) buttons rendered after Add link. */
	extra?: React.ReactNode;
}) {
	const input = useRef<HTMLInputElement>(null);
	const root = useRef<HTMLDivElement>(null);
	const id = useId();
	const [open, setOpen] = useState(false),
		[name, setName] = useState(''),
		[url, setUrl] = useState(''),
		[error, setError] = useState('');

	function close(next: boolean) {
		setOpen(next);
		if (!next) {
			setName('');
			setUrl('');
			setError('');
		}
	}
	function addLink(e: React.FormEvent) {
		// The dialog is portalled to <body>, but React still bubbles its submit up the component
		// tree: without stopPropagation it reaches the report's own <form onSubmit={save}> and
		// saves the report before the new attachment is in the draft.
		e.preventDefault();
		e.stopPropagation();
		const href = safeAttachmentLink(url.trim());
		if (!href) {
			setError('Gunakan link HTTP atau HTTPS yang valid.');
			return;
		}
		holdScrollPosition(root.current);
		onLink?.({name: name.trim() || new URL(href).hostname, url: href});
		close(false);
	}

	return (
		<div className="attachment-actions" ref={root}>
			<div className="attachment-actions-buttons">
				<Button type="button" variant="outline" size="sm" disabled={disabled || busy} onClick={() => input.current?.click()}>
					<Upload size={15} />
					{busy ? 'Uploading…' : 'Upload'}
				</Button>
				{onLink && (
					<Button type="button" variant="outline" size="sm" disabled={disabled || busy} onClick={() => setOpen(true)}>
						<LinkIcon size={15} />
						Add link
					</Button>
				)}
				{extra}
				<input
					ref={input}
					type="file"
					multiple
					hidden
					accept={accept}
					aria-label={uploadLabel}
					onChange={e => {
						e.stopPropagation();
						const files = Array.from(e.target.files || []);
						e.target.value = '';
						if (!files.length) return;
						holdScrollPosition(root.current);
						Promise.resolve(onFiles(files)).finally(() => holdScrollPosition(root.current, 900));
					}}
				/>
			</div>
			{hint && <p className="muted text-xs">{hint}</p>}
			{onLink && (
				<Dialog open={open} onOpenChange={close}>
					<DialogContent className="portal attachment-link-dialog" onCloseAutoFocus={e => e.preventDefault()}>
						<form onSubmit={addLink}>
							<DialogHeader>
								<DialogTitle>Add link</DialogTitle>
								<DialogDescription>Tautan ditampilkan sebagai attachment pada report.</DialogDescription>
							</DialogHeader>
							<div className="field">
								<label htmlFor={`${id}-url`}>URL *</label>
								<input
									id={`${id}-url`}
									type="url"
									placeholder="https://…"
									maxLength={2000}
									value={url}
									autoFocus
									onChange={e => {
										setUrl(e.target.value);
										setError('');
									}}
								/>
							</div>
							<div className="field">
								<label htmlFor={`${id}-name`}>Label</label>
								<input id={`${id}-name`} placeholder="Opsional" maxLength={200} value={name} onChange={e => setName(e.target.value)} />
							</div>
							<InlineAlert message={error} />
							<DialogFooter>
								<Button type="button" variant="outline" onClick={() => close(false)}>
									Cancel
								</Button>
								<Button type="submit" disabled={!url.trim()}>
									<LinkIcon size={15} />
									Add link
								</Button>
							</DialogFooter>
						</form>
					</DialogContent>
				</Dialog>
			)}
		</div>
	);
}
