'use client';
import DevicePushSettings from '@/components/portal/device-push-settings';
import {useFeedbackState} from '@/components/runtime/feedback-toast';
import {useDraftCache} from '@/lib/use-draft-cache';
import {MemberActions} from '@/components/portal/member-actions';
import {PaginatedTable} from '@/components/portal/paginated-table';
import {LocalizedView} from '@/components/portal/localized-view';

import {usePreferences} from '@/components/portal/preferences';
import {sortMembers,assignmentValue,accountAccess,canManageMembers,type MemberSortKey} from '@/lib/member-directory';
import {useRef,useState} from 'react';
import {useViewportFill} from '@/components/portal/use-viewport-fill';
import {Upload,ShieldCheck,ArrowUpDown,UserRound,Bell,Compass,Users,Pencil,X,Check,Settings} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Tabs,TabsContent,TabsList,TabsTrigger} from '@/components/ui/tabs';
import {Switch} from '@/components/ui/switch';
import {usePortal,Avatar} from '@/components/portal/provider';

export default function SettingsPage(){
 const {t}=usePreferences();
 const fill=useRef<HTMLDivElement>(null);
 useViewportFill(fill);
 const {profile,members,saveProfile,mode,uploadAvatar}=usePortal();
 const [busy,setBusy]=useState(false);
 const [editing,setEditing]=useState(false);
 const [name,setName]=useState(profile.name),[badgeNumber,setBadgeNumber]=useState(profile.badgeNumber||''),[avatar,setAvatar]=useState(profile.avatar),[enabled,setEnabled]=useState(profile.notifications),[message,setMessage]=useFeedbackState('', 'notice'),[sort,setSort]=useState<MemberSortKey>('name'),[direction,setDirection]=useState<'asc'|'desc'>('asc');
 const dirty=badgeNumber!==(profile.badgeNumber||'')||name!==profile.name||enabled!==profile.notifications;
 useDraftCache(`sahd-draft:profile:${profile.id}`,{name,badgeNumber,enabled},saved=>{if(typeof saved?.name==='string'&&typeof saved.enabled==='boolean'){setName(saved.name);setBadgeNumber(saved.badgeNumber||'');setEnabled(saved.enabled);if(saved.name!==profile.name||(saved.badgeNumber||'')!==(profile.badgeNumber||''))setEditing(true)}},dirty);
 async function upload(file?:File){if(!file)return;if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>2*1024*1024){setMessage('Gunakan PNG, JPEG atau WebP maksimal 2 MB.');return}if(mode==='live'){setBusy(true);try{setAvatar(await uploadAvatar(file));setMessage('Foto profil tersimpan.')}catch(e){setMessage(e instanceof Error?e.message:'Upload gagal.')}finally{setBusy(false)}return}const reader=new FileReader();reader.onload=()=>{setAvatar(String(reader.result));setMessage('Foto siap disimpan.')};reader.onerror=()=>setMessage('Foto gagal dibaca.');reader.readAsDataURL(file)}
 async function save(e?:React.FormEvent){e?.preventDefault();if(!name.trim()){setMessage('Nama tidak boleh kosong.');return}setBusy(true);try{await saveProfile({...profile,name:name.trim(),badgeNumber:badgeNumber.trim(),avatar,notifications:enabled});setMessage(mode==='demo'?'Profil demo tersimpan di browser ini.':'Profil tersimpan.');setEditing(false)}catch(e){setMessage(e instanceof Error?e.message:'Profil gagal disimpan.')}finally{setBusy(false)}}
 function cancelEdit(){setName(profile.name);setBadgeNumber(profile.badgeNumber||'');setAvatar(profile.avatar);setEditing(false)}
 const list=sortMembers(members,sort,direction);const changeSort=(key:MemberSortKey)=>{setSort(key);setDirection(sort===key&&direction==='asc'?'desc':'asc')};
 const badge=profile.badgeNumber?.trim()&&profile.badgeNumber.trim()!=='-'?profile.badgeNumber.trim():'';
 const division=profile.division==='Belum ditetapkan'?'':profile.division;
 const positions=(profile.position||'').split(',').map(v=>v.trim()).filter(Boolean);
 const editButton=<Button type="button" variant="outline" size="sm" className="account-edit" onClick={()=>setEditing(true)}>{t('Edit')}<Pencil size={14}/></Button>;
 const status=message?<p className="muted text-xs" role="status">{message}</p>:null;
 return <LocalizedView>{<>
  <p className="label mb-2">{t('Your Workspace Profile')}</p>
  <h1>{t('Account Settings')}</h1>
  <p className="muted text-xs mt-2 mb-6">{t('Manage your profile, preferences, and member directory.')}</p>
  <Tabs ref={fill} defaultValue="profile" orientation="vertical" className="account-settings">
   <aside className="account-nav-pane">
   <div className="account-nav-title"><Settings size={18}/>{t('Settings')}</div>
   <p className="account-nav-label">{t('Account')}</p>
   <TabsList variant="line" className="account-nav">
    <TabsTrigger value="profile"><UserRound size={16}/>{t('My Profile')}</TabsTrigger>
    <TabsTrigger value="notifications"><Bell size={16}/>{t('Notifications')}</TabsTrigger>
    <TabsTrigger value="tutorial"><Compass size={16}/>{t('Website Tutorial')}</TabsTrigger>
    <TabsTrigger value="members"><Users size={16}/>{t('Members')}</TabsTrigger>
   </TabsList>
   </aside>

   <TabsContent value="profile" className="account-content">
    <h2 className="account-content-title">{t('My Profile')}</h2>
    <section className="account-card account-hero">
     <div className="account-hero-avatar"><Avatar profile={{name,avatar}}/>{editing&&<label className="account-photo-upload" aria-label={t('Change Profile Photo')}><Upload size={14}/><input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={e=>upload(e.target.files?.[0])}/></label>}</div>
     <div className="account-hero-text">
      <strong data-no-translate>{name||profile.name}</strong>
      <span>{positions.join(' · ')||t('Unassigned')}</span>
      <small>{[division,badge||t('No badge number')].filter(Boolean).join(' · ')}</small>
      {editing&&<small className="account-photo-hint">PNG, JPEG, WebP · maksimal 2 MB</small>}
     </div>
     {!editing&&editButton}
    </section>

    <form onSubmit={save} className="account-card">
     <div className="account-card-head"><h3>{t('Personal Information')}</h3>{editing?<div className="account-card-actions"><Button type="button" variant="ghost" size="sm" onClick={cancelEdit} disabled={busy}><X size={14}/>{t('Cancel')}</Button><Button type="submit" size="sm" disabled={busy}><Check size={14}/>{busy?'Saving…':t('Save Changes')}</Button></div>:editButton}</div>
     {editing?<div className="account-fields">
      <div className="field"><label htmlFor="displayName">{t('Display Name')}</label><input id="displayName" required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></div>
      <div className="field"><label htmlFor="badgeNumber">Badge Number</label><input id="badgeNumber" maxLength={20} placeholder={t('No badge number')} value={badgeNumber} onChange={e=>setBadgeNumber(e.target.value)}/></div>
     </div>:<dl className="account-info">
      <div><dt>{t('Display Name')}</dt><dd data-no-translate>{profile.name}</dd></div>
      <div><dt>Badge Number</dt><dd data-no-translate>{badge||t('No badge number')}</dd></div>
      <div><dt>{t('Account Access')}</dt><dd>{accountAccess(profile)}</dd></div>
      <div><dt>{t('Team')}</dt><dd>{profile.teams?.filter(Boolean).join(', ')||t('Unassigned')}</dd></div>
     </dl>}
     {status}
    </form>

    <section className="account-card">
     <div className="account-card-head"><h3><ShieldCheck size={17}/>{t('Role & Division')}</h3></div>
     <dl className="account-info">
      <div><dt>{t('Role')}</dt><dd>{profile.role||t('Unassigned')}</dd></div>
      <div><dt>{t('Division')}</dt><dd>{division?<span className="badge" data-division={division}>{division}</span>:t('Unassigned')}</dd></div>
      <div className="account-info-wide"><dt>{t('Position')}</dt><dd>{positions.length?<span className="flex flex-wrap gap-2">{positions.map(item=><span key={item} className="badge">{item}</span>)}</span>:t('Unassigned')}</dd></div>
     </dl>
     <p className="muted text-xs mt-4">{t('Hubungi tim HR, Admin, atau Superadmin untuk mengubah role dan penugasan.')}</p>
    </section>
   </TabsContent>

   <TabsContent value="notifications" className="account-content">
    <h2 className="account-content-title">{t('Notifications')}</h2>
    <section className="account-card">
     <div className="account-card-head"><div><h3>{t('Notification Preferences')}</h3><p className="muted text-xs mt-1">{t('Show popups for new notifications. Your inbox remains available.')}</p></div><Switch aria-label="Aktifkan notifikasi" checked={enabled} onCheckedChange={setEnabled}/></div>
     {enabled!==profile.notifications&&<div className="account-card-actions"><Button type="button" variant="ghost" size="sm" onClick={()=>setEnabled(profile.notifications)}>{t('Cancel')}</Button><Button type="button" size="sm" disabled={busy} onClick={()=>save()}>{busy?'Saving…':t('Save Changes')}</Button></div>}
     {status}
    </section>
    <section className="account-card account-push"><DevicePushSettings/></section>
   </TabsContent>

   <TabsContent value="tutorial" className="account-content">
    <h2 className="account-content-title">{t('Website Tutorial')}</h2>
    <section className="account-card">
     <div className="account-card-head"><div><h3>{t('Website Tutorial')}</h3><p className="muted text-xs mt-1">{t('Replay the portal guide at any time.')}</p></div><Button type="button" variant="outline" size="sm" onClick={()=>window.dispatchEvent(new Event('sahd-start-tutorial'))}>{t('Start Tutorial')}</Button></div>
    </section>
   </TabsContent>

   <TabsContent value="members" className="account-content">
    <div className="account-content-title account-members-head"><div><h2>{t('Workspace Members')}</h2><p className="muted text-xs mt-1">{t('All registered workspace accounts.')}{mode==='demo'?' · data demo':''}</p></div><span className="badge">{members.length} members</span></div>
    <section className="account-card">
     <div className="overflow-x-auto workspace-members-scroll"><PaginatedTable className="data-table workspace-members-table"><thead><tr>{([['name','Name'],['badgeNumber','Badge Number'],['role','Role'],['division','Division'],['position','Position'],['teams','Team']] as [MemberSortKey,string][]).map(([key,label])=><th key={key} className={key==='position'?'member-position-cell':undefined} aria-sort={sort===key?(direction==='asc'?'ascending':'descending'):'none'}><button type="button" className="member-sort" onClick={()=>changeSort(key)}>{t(label)} {sort===key?(direction==='asc'?'↑':'↓'):<ArrowUpDown size={13}/>}</button></th>)}{canManageMembers(profile)&&<th>Action</th>}</tr></thead><tbody>{list.map(m=><tr key={m.id}><td><div className="flex items-center gap-3"><Avatar profile={m}/><b data-no-translate>{m.name}</b><span className={`access-badge access-${accountAccess(m).toLowerCase()}`}>{accountAccess(m)}</span>{m.id===profile.id&&<small>{t('You')}</small>}</div></td><td data-no-translate>{m.badgeNumber?.trim()&&m.badgeNumber.trim()!=='-'?m.badgeNumber.trim():t('No badge number')}</td><td>{['Admin','Member','Superadmin'].includes(m.role)?'-':assignmentValue(m.role)||'-'}</td><td>{assignmentValue(m.division)?<span className="badge" data-division={m.division}>{m.division}</span>:'-'}</td><td className="member-position-cell">{assignmentValue(m.position)?<div className="member-position-badges">{m.position!.split(',').map(v=><span className="badge" key={v} title={v.trim()}>{v.trim()}</span>)}</div>:'-'}</td><td>{m.teams?.filter(Boolean).join(', ')||'-'}</td>{canManageMembers(profile)&&<td><MemberActions member={m}/></td>}</tr>)}</tbody></PaginatedTable></div>
     {!list.length&&<p className="empty">{t('No matching members.')}</p>}
    </section>
   </TabsContent>
  </Tabs>
 </>}</LocalizedView>
}
