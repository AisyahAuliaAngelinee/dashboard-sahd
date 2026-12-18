'use client';
/**
 * On-screen rendering of a plain-text report (Surgery, Plastic Surgery). Divider lines become a rule
 * that fits the page instead of wrapping, and all-caps section titles are set as headings.
 * Copy, PDF and DOCX keep using the plain text.
 */
import {REPORT_DIVIDER as DIVIDER, isReportHeading} from './report-document-lines';

export default function ReportDocument({text}: {text: string}) {
	return (
		<div className="fire-document report-document" data-no-translate>
			{text.split('\n').map((line, i, all) =>
				!line.trim() ? (
					// A blank line is a short gap; repeated blank lines count once.
					i > 0 && !all[i - 1].trim() ? null : <p key={i} className="report-gap" aria-hidden />
				) : DIVIDER.test(line) ? (
					<hr key={i} />
				) : isReportHeading(line) ? (
					<h4 key={i}>{line.trim()}</h4>
				) : (
					<p key={i}>{line}</p>
				),
			)}
		</div>
	);
}
