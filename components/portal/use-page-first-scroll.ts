'use client';
import {useEffect, type RefObject} from 'react';

/**
 * While the element's top edge is still below the sticky topbar, scrolling down over it moves the page
 * instead of the pane under the cursor. Once the element meets the topbar its own panes take over, and
 * scrolling back up at the top of a pane hands back to the page through normal scroll chaining.
 * Only wheel input is redirected: on touch screens the page scrolls naturally.
 */
export function usePageFirstScroll(ref: RefObject<HTMLElement | null>) {
	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		const onWheel = (event: WheelEvent) => {
			if (event.deltaY <= 0 || event.ctrlKey) return;
			const limit = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--topbar-bottom')) || 0;
			const gap = el.getBoundingClientRect().top - limit;
			if (gap <= 1) return;
			event.preventDefault();
			window.scrollBy({top: Math.min(event.deltaY, gap)});
		};
		el.addEventListener('wheel', onWheel, {passive: false});
		return () => el.removeEventListener('wheel', onWheel);
	}, [ref]);
}
