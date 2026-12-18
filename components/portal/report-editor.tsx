'use client';
import {LocalizedView} from '@/components/portal/localized-view';

import {useEffect} from 'react';
import {useEditor,EditorContent} from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {ReportDocumentLines} from './report-document-lines';
import {Bold,Italic,Underline,List,ListOrdered,Heading2,Quote,Undo,Redo,Strikethrough} from 'lucide-react';
export function textHtml(text:string){return text.split('\n').map(line=>`<p>${line.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}</p>`).join('')}
type DocNode={type?:string;text?:string;attrs?:Record<string,unknown>;content?:DocNode[]};
/** Plain text of the editor content that keeps list markers ("- " and "1. "), nested lists indented. */
export function editorText(doc:DocNode){
 const lines:string[]=[];
 const inline=(n:DocNode):string=>n.type==='text'?n.text||'':n.type==='hardBreak'?'\n':(n.content||[]).map(inline).join('');
 const block=(n:DocNode,indent=''):void=>{
  if(n.type==='bulletList'||n.type==='orderedList'){const start=Number(n.attrs?.start)||1;(n.content||[]).forEach((item,i)=>{const marker=n.type==='orderedList'?`${start+i}. `:'- ';let first=true;for(const child of item.content||[]){if(child.type==='bulletList'||child.type==='orderedList')block(child,indent+'  ');else{const text=inline(child);lines.push((first?indent+marker:indent+' '.repeat(marker.length))+text);first=false}}if(first)lines.push(indent+marker)});return}
  if(n.type==='blockquote'){(n.content||[]).forEach(c=>block(c,indent));return}
  if(n.type==='doc'){(n.content||[]).forEach(c=>block(c,indent));return}
  lines.push(indent+inline(n));
 };
 block(doc);return lines.join('\n');
}
export default function ReportEditor({label,value,html,onChange,readOnly=false,documentStyle=false}:{label:string;value:string;html?:string;readOnly?:boolean;documentStyle?:boolean;onChange:(text:string,html:string)=>void}){
 const editor=useEditor({extensions:[StarterKit.configure({link:false}),...(documentStyle?[ReportDocumentLines]:[])],immediatelyRender:false,editable:!readOnly,content:html||textHtml(value),editorProps:{attributes:{role:'textbox','aria-label':label,'aria-multiline':'true'}},onUpdate:({editor})=>onChange(editorText(editor.getJSON()),editor.getHTML())});
 useEffect(()=>{if(editor&&(html?editor.getHTML()!==html:editorText(editor.getJSON())!==value))editor.commands.setContent(html||textHtml(value),{emitUpdate:false})},[editor,value,html]);
 useEffect(()=>{editor?.setEditable(!readOnly)},[editor,readOnly]);
 const items=[['Bold',Bold,()=>editor?.chain().focus().toggleBold().run(),'bold'],['Italic',Italic,()=>editor?.chain().focus().toggleItalic().run(),'italic'],['Underline',Underline,()=>editor?.chain().focus().toggleUnderline().run(),'underline'],['Strikethrough',Strikethrough,()=>editor?.chain().focus().toggleStrike().run(),'strike'],['Bullet list',List,()=>editor?.chain().focus().toggleBulletList().run(),'bulletList'],['Numbered list',ListOrdered,()=>editor?.chain().focus().toggleOrderedList().run(),'orderedList'],['Heading',Heading2,()=>editor?.chain().focus().toggleHeading({level:2}).run(),'heading'],['Quote',Quote,()=>editor?.chain().focus().toggleBlockquote().run(),'blockquote'],['Undo',Undo,()=>editor?.chain().focus().undo().run(),''],['Redo',Redo,()=>editor?.chain().focus().redo().run(),'']] as const;
 return <LocalizedView>{<div className="report-rich-editor" data-document={documentStyle||undefined}>{!readOnly&&<div className="report-editor-toolbar" role="toolbar" aria-label={`${label} formatting`}>{items.map(([name,Icon,action,active])=><button key={name} type="button" aria-label={`${label}: ${name}`} title={name} aria-pressed={active?editor?.isActive(active):undefined} onClick={action}><Icon size={15}/></button>)}</div>}<EditorContent editor={editor}/></div>}</LocalizedView>
}
