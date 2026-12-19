"use client";
import type { AnchorHTMLAttributes, MouseEvent } from "react";

/**
 * One way to reach consultation messaging from anywhere on the public site.
 * The floating message icon, the navbar "Consultation" link and any future CTA all
 * go through here, so they always open the same panel in PublicConsultationHub.
 */
export const CONSULTATION_EVENT = "sahd-open-consultation";
/** "messages" opens the messaging panel; "request" opens the new-consultation form. */
export type ConsultationIntent = "messages" | "request";

export function openConsultation(intent: ConsultationIntent = "messages") {
	window.dispatchEvent(
		new CustomEvent<ConsultationIntent>(CONSULTATION_EVENT, { detail: intent }),
	);
}

/** Reads the intent from a CONSULTATION_EVENT; plain Events (older callers) mean "messages". */
export function consultationIntent(event: Event): ConsultationIntent {
	return (event as CustomEvent<ConsultationIntent>).detail === "request"
		? "request"
		: "messages";
}

type TriggerProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
	intent?: ConsultationIntent;
	/** Runs before the panel opens, e.g. to close a menu. */
	onOpen?: () => void;
};

/**
 * Link that opens consultation messaging in place. It keeps a real href, so it still
 * works without JavaScript and when opened in a new tab (ctrl/cmd/middle click).
 */
export function ConsultationTrigger({
	intent = "messages",
	href = intent === "request" ? "/consultation" : "/consultation/dashboard",
	onOpen,
	onClick,
	children,
	...props
}: TriggerProps) {
	function handle(event: MouseEvent<HTMLAnchorElement>) {
		onClick?.(event);
		if (
			event.defaultPrevented ||
			event.button !== 0 ||
			event.metaKey ||
			event.ctrlKey ||
			event.shiftKey ||
			event.altKey
		)
			return;
		event.preventDefault();
		onOpen?.();
		openConsultation(intent);
	}
	return (
		<a href={href} onClick={handle} {...props}>
			{children}
		</a>
	);
}
