import {useState} from 'react';
import {ActionButton,TextInput} from '@/components/design-system/controls';
import {fetchApi} from '@/lib/readCache';
import {apiUrl} from '@/lib/api';
import {validRequirementOwner} from '@/lib/requirementChecklist';

export interface MailingContact {id:string;name:string;email:string}
export default function RequirementMailingList({contacts,onChange,onReload,loadError,disabled}:{contacts:MailingContact[];onChange:(contacts:MailingContact[])=>void;onReload:()=>void;loadError:string;disabled?:boolean}){
 const [editing,setEditing]=useState(''),[name,setName]=useState(''),[email,setEmail]=useState(''),[query,setQuery]=useState(''),[removing,setRemoving]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const reset=()=>{setEditing('');setName('');setEmail('');};
 const sorted=(items:MailingContact[])=>[...items].sort((a,b)=>a.name.localeCompare(b.name)||a.email.localeCompare(b.email));
 const save=async()=>{
  setBusy(true);setMessage('');
  try{
   const response=await fetchApi(apiUrl(`/requirements/owners${editing?`/${encodeURIComponent(editing)}`:''}`),{method:editing?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,email})}),body=await response.json();
   if(!response.ok)throw new Error(body.error||'Could not save contact.');
   onChange(sorted(editing?contacts.map(contact=>contact.id===editing?body.owner:contact):[...contacts,body.owner]));reset();setMessage('Contact saved to the shared mailing list.');
  }catch(error){setMessage(error instanceof Error?error.message:'Could not save contact.');}finally{setBusy(false);}
 };
 const remove=async(id:string)=>{
  setBusy(true);setMessage('');
  try{
   const response=await fetchApi(apiUrl(`/requirements/owners/${encodeURIComponent(id)}`),{method:'DELETE'}),body=await response.json();
   if(!response.ok)throw new Error(body.error||'Could not remove contact.');
   onChange(contacts.filter(contact=>contact.id!==id));if(editing===id)reset();setRemoving('');setMessage('Contact removed. Existing quote assignments are unchanged.');
  }catch(error){setMessage(error instanceof Error?error.message:'Could not remove contact.');}finally{setBusy(false);}
 };
 return <details className="worksheet-disclosure border border-border bg-background" data-requirement-mailing-list><summary className="worksheet-disclosure-title min-h-12 cursor-pointer py-3 text-sm font-semibold">Manage mailing list ({contacts.length})</summary><div className="worksheet-disclosure-content space-y-3">
  <p className="text-xs text-zinc-500">Shared across projects and both pricing modes. Contacts do not need app accounts. Saving contacts does not save the quote or send email. Editing or removing a contact does not change existing owner assignments.</p>
  <div className="flex items-center gap-3"><ActionButton disabled={busy||disabled} onClick={onReload}>Refresh mailing list</ActionButton>{loadError&&<p role="alert" className="text-xs text-amber-700">{loadError}</p>}</div>
  <div className="grid grid-cols-[minmax(280px,1fr)_2fr] gap-5">
   <form className="space-y-3" onSubmit={event=>{event.preventDefault();if(name.trim()&&validRequirementOwner(email)&&!busy&&!disabled&&!loadError)void save();}}>
    <p className="text-sm font-medium">{editing?'Edit contact':'Add contact'}</p>
    <label className="block text-xs">Contact name<TextInput aria-label="Mailing contact name" className="mt-1" maxLength={120} value={name} onChange={event=>setName(event.target.value)} disabled={busy||disabled}/></label>
    <label className="block text-xs">Email address<TextInput aria-label="Mailing contact email" type="email" className="mt-1" maxLength={254} placeholder="name@jdidistribution.com" value={email} onChange={event=>setEmail(event.target.value)} disabled={busy||disabled}/></label>
    {email&&!validRequirementOwner(email)&&<p className="text-xs text-amber-700">Enter a valid JDI email address.</p>}
    <div className="flex gap-2"><ActionButton type="submit" tone="primary" loading={busy} disabled={disabled||!!loadError||!name.trim()||!validRequirementOwner(email)}>{editing?'Save contact':'Add contact'}</ActionButton>{editing&&<ActionButton disabled={busy} onClick={reset}>Cancel edit</ActionButton>}</div>
   </form>
   <div><TextInput aria-label="Search mailing list" placeholder="Search contacts by name or email" value={query} onChange={event=>setQuery(event.target.value)}/><ul className="mt-2 max-h-72 divide-y divide-base-300 overflow-y-auto" aria-label="Mailing list contacts">{contacts.filter(contact=>`${contact.name} ${contact.email}`.toLowerCase().includes(query.toLowerCase())).map(contact=><li key={contact.id} className="flex items-center justify-between gap-3 py-2"><div className="min-w-0 text-xs"><p className="font-medium">{contact.name}</p><p className="break-all text-zinc-500">{contact.email}</p></div><div className="flex shrink-0 gap-2">{removing===contact.id?<><ActionButton tone="danger" disabled={disabled||busy} onClick={()=>void remove(contact.id)}>Confirm removal</ActionButton><ActionButton disabled={busy} onClick={()=>setRemoving('')}>Keep contact</ActionButton></>:<><ActionButton disabled={disabled||busy} onClick={()=>{setEditing(contact.id);setName(contact.name);setEmail(contact.email);setRemoving('');setMessage('');}} aria-label={`Edit ${contact.name}`}>Edit</ActionButton><ActionButton disabled={disabled||busy} onClick={()=>setRemoving(contact.id)} aria-label={`Remove ${contact.name}`}>Remove</ActionButton></>}</div></li>)}</ul>{!contacts.length&&!loadError&&<p className="mt-3 text-xs text-zinc-500">No contacts yet. Add one to start the mailing list.</p>}</div>
  </div>{message&&<p role="status" className="text-xs">{message}</p>}
 </div></details>;
}
