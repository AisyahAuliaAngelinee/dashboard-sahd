'use client';
/**
 * On-screen rendering of a plain-text report (Surgery, Plastic Surgery). Divider lines become a rule
 * that fits the page instead of wrapping, and all-caps section titles are set as headings.
 * Copy, PDF and DOCX keep using the plain text.
 */
const DIVIDER = /^\s*[=\-_]{10,}\s*$/;
const HEADING = /^[A-Z0-9][A-Z0-9 &—()₂/,.-]{2,}$/;

export default function ReportDocument({text}: {text: string}) {
	return (
		<div className="fire-document report-document" data-no-translate>
			{text.split('\n').map((line, i) =>
				DIVIDER.test(line) ? (
					<hr key={i} />
				) : HEADING.test(line.trim()) && /[A-Z]{3}/.test(line) ? (
					<h4 key={i}>{line.trim()}</h4>
				) : (
					<p key={i}>{line || '\u00a0'}</p>
				),
			)}
		</div>
	);
}
