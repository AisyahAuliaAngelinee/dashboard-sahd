'use client';
import {List} from 'lucide-react';
import {usePreferences} from './preferences';
import {Button} from '@/components/animate-ui/components/buttons/button';

export function TableNavigation({onTable,disabled=false}:{onTable:()=>void;disabled?:boolean}){
 const {language}=usePreferences();
 return <div className="table-navigation"><Button type="button" variant="outline" disabled={disabled} onClick={onTable}><List size={16}/>{language==='id'?'Kembali ke Table':'Back to Table'}</Button></div>;
}
