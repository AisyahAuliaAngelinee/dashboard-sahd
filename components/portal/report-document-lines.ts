import {Extension} from '@tiptap/core';
import {Plugin, PluginKey} from '@tiptap/pm/state';
import {Decoration, DecorationSet} from '@tiptap/pm/view';
import type {Node as ProseMirrorNode} from '@tiptap/pm/model';

/** A line of "=", "-" or "_" that separates report sections. */
export const REPORT_DIVIDER = /^\s*[=\-_]{10,}\s*$/;
/** An all-caps line such as "ANAMNESIS" or "VITAL SIGN CONDITION". */
export const REPORT_HEADING = /^[A-Z0-9][A-Z0-9 &—()₂/,.-]{2,}$/;
export const isReportHeading = (line: string) => REPORT_HEADING.test(line.trim()) && /[A-Z]{3}/.test(line);

function decorations(doc: ProseMirrorNode) {
	const found: Decoration[] = [];
	doc.forEach((node, offset) => {
		if (node.type.name !== 'paragraph') return;
		const text = node.textContent;
		const kind = !text.trim() ? 'report-line-gap' : REPORT_DIVIDER.test(text) ? 'report-line-divider' : isReportHeading(text) ? 'report-line-heading' : '';
		if (kind) found.push(Decoration.node(offset, offset + node.nodeSize, {class: kind}));
	});
	return DecorationSet.create(doc, found);
}

/**
 * Shows the editable report like the read-only report document: divider lines appear as a rule,
 * all-caps section titles as headings and blank lines as a short gap. Display only: the text, copy and exports are unchanged.
 */
export const ReportDocumentLines = Extension.create({
	name: 'reportDocumentLines',
	addProseMirrorPlugins() {
		return [
			new Plugin({
				key: new PluginKey('reportDocumentLines'),
				state: {
					init: (_, {doc}) => decorations(doc),
					apply: (tr, old) => (tr.docChanged ? decorations(tr.doc) : old),
				},
				props: {
					decorations(state) {
						return this.getState(state);
					},
				},
			}),
		];
	},
});
