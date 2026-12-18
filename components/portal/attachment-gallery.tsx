'use client';
import {useEffect, useRef, type ReactNode} from 'react';
import {motion} from 'framer-motion';
import Viewer from 'viewerjs';
import 'viewerjs/dist/viewer.css';
import {ExternalLink, FileText, Link as LinkIcon, Maximize2, Trash2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import type {FireAttachment} from '@/lib/fire-attachments';

/** A gallery tile: a stored attachment, or a custom tile (thumb + onOpen), e.g. a linked patient consent. */
export type GalleryItem = FireAttachment & {thumb?: ReactNode; onOpen?: () => void; meta?: string; removeLabel?: string};

const size = (bytes?: number) => (!bytes ? '' : bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`);

/**
 * Attachments as a thumbnail grid. Images open in a fullscreen Viewer.js gallery with zoom, 1:1,
 * rotate, flip, previous/next and a thumbnail strip; videos play inline and other files open in a new tab.
 */
export function AttachmentGallery({items, onRemove, busy}: {items: GalleryItem[]; onRemove?: (id: string) => void; busy?: boolean}) {
	const images = items.filter(a => a.kind === 'image' && a.url);
	const source = useRef<HTMLUListElement>(null);
	const viewer = useRef<Viewer | null>(null);
	const imageKey = images.map(a => a.id).join('|');

	useEffect(() => {
		if (!source.current || !images.length) return;
		viewer.current = new Viewer(source.current, {
			className: 'sahd-viewer',
			title: [1, (image: HTMLImageElement, data: Record<string, number>) => `${image.alt} (${data.naturalWidth} × ${data.naturalHeight})`],
			toolbar: {zoomIn: 1, zoomOut: 1, oneToOne: 1, reset: 1, prev: 1, play: 0, next: 1, rotateLeft: 1, rotateRight: 1, flipHorizontal: 1, flipVertical: 1},
			navbar: images.length > 1,
			transition: true,
			zIndex: 2000,
		});
		return () => {
			viewer.current?.destroy();
			viewer.current = null;
		};
		// The viewer is rebuilt only when the set of images changes.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [imageKey]);

	if (!items.length) return null;
	return (
		<>
			<ul ref={source} hidden aria-hidden>
				{images.map(a => (
					<li key={a.id}>
						<img src={a.url} alt={a.name} />
					</li>
				))}
			</ul>
			<div className="attachment-gallery">
				{items.map((a, index) => {
					const imageIndex = images.indexOf(a);
					return (
						<motion.figure
							key={a.id}
							className="attachment-tile"
							data-kind={a.kind}
							initial={{opacity: 0, y: 6}}
							animate={{opacity: 1, y: 0}}
							transition={{duration: 0.2, delay: Math.min(index, 8) * 0.03}}
							whileHover={{y: -2}}>
							{a.onOpen ? (
								<button type="button" className="attachment-thumb attachment-custom" aria-label={`Preview ${a.name}`} onClick={a.onOpen}>
									{a.thumb}
									<span className="attachment-zoom" aria-hidden>
										<Maximize2 size={15} />
									</span>
								</button>
							) : a.kind === 'image' && a.url ? (
								<button type="button" className="attachment-thumb" aria-label={`Preview ${a.name}`} onClick={() => viewer.current?.view(imageIndex)}>
									<img src={a.url} alt="" loading="lazy" />
									<span className="attachment-zoom" aria-hidden>
										<Maximize2 size={15} />
									</span>
								</button>
							) : a.kind === 'video' && a.url ? (
								<video className="attachment-thumb" controls preload="metadata" src={a.url} aria-label={a.name} />
							) : (
								<a className="attachment-thumb attachment-file" href={a.url} target="_blank" rel="noreferrer" download={a.kind === 'file' ? a.name : undefined}>
									{a.kind === 'link' ? <LinkIcon size={26} /> : <FileText size={26} />}
									<span>{a.kind === 'link' ? 'Link' : a.name.split('.').pop()?.toUpperCase() || 'FILE'}</span>
								</a>
							)}
							<figcaption>
								<span className="attachment-name" data-no-translate title={a.name}>{a.name}</span>
								<span className="attachment-meta">
									{a.meta || size(a.size)}
									{a.kind !== 'image' && !a.onOpen && a.url && (
										<a href={a.url} target="_blank" rel="noreferrer" aria-label={`Open ${a.name}`}>
											<ExternalLink size={13} />
										</a>
									)}
								</span>
								{onRemove && (
									<Button type="button" variant="ghost" size="icon-sm" className="attachment-remove" disabled={busy} aria-label={a.removeLabel || `Remove attachment ${a.name}`} onClick={() => onRemove(a.id)}>
										<Trash2 size={14} />
									</Button>
								)}
							</figcaption>
						</motion.figure>
					);
				})}
			</div>
		</>
	);
}
