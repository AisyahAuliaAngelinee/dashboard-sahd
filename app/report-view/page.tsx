import type {Metadata} from 'next';
import '@/app/report-view.css';
import ReportPdfView from '@/components/report-view/report-pdf-view';
export const metadata:Metadata={title:'SAHD Report',robots:{index:false,follow:false}};
export default function ReportViewPage(){return <ReportPdfView/>}
