'use client';
import {useLayoutEffect, type RefObject} from 'react';

/**
 * Writes the element's distance from the top of the page to its --fill-top custom property, so CSS can
 * make it exactly as tall as the rest of the viewport (`height: calc(100dvh - var(--fill-top))`).
 * Re-measured when the window or the page layout above it changes size.
 */
export function useViewportFill(ref: RefObject<HTMLElement | null>) {
	useLayoutEffect(() => {
		const el = ref.current;
		if (!el) return;
		let frame = 0;
		const measure = () => el.style.setProperty('--fill-top', `${Math.round(el.getBoundingClientRect().top + window.scrollY)}px`);
		const update = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(measure);
		};
		measure();
		const observer = new ResizeObserver(update);
		observer.observe(document.body);
		window.addEventListener('resize', update);
		return () => {
			cancelAnimationFrame(frame);
			observer.disconnect();
			window.removeEventListener('resize', update);
		};
	}, [ref]);
}
