import DealSearchInput from './DealSearchInput';
import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {Check,ChevronDown,Plus} from 'lucide-react';
import FieldGroupHeader from '@/components/design-system/FieldGroupHeader';
import {TextInput} from '@/components/design-system/controls';
import {BRANDS,type BrandId} from '@/lib/brands';
import {bulkCustomerDetails} from '@/lib/bulkCustomer';
import type {BulkWorksheet} from '@/lib/bulkPricing';
const inputCls='h-9 w-full min-w-0 text-xs',manualInputCls=inputCls;
const SALES_REPRESENTATIVES=['Justin Jordan','Greg Portnoy','Candice Graham'];
function FieldLabel({children}:{children:ReactNode}){return <label className="mb-1 flex min-h-4 items-center gap-2 text-[0.7rem] font-medium text-zinc-700">{children}</label>;}
function SubsectionHeader({label}:{label:string;tone?:string}){return <FieldGroupHeader title={label}/>;}
/** Controlled Bulk fields mirror Customer project without reading or writing its context. */
export default function BulkCustomerSections({worksheet,onChange}:{worksheet:BulkWorksheet;onChange:(patch:Partial<BulkWorksheet>)=>void}){
 const details=bulkCustomerDetails(worksheet),customer={customer:worksheet.customer,name:worksheet.contact,...details};
 const selectedBrand=worksheet.brandId||'jdi',setSelectedBrand=(brandId:BrandId)=>onChange({brandId});
 const crmDealName=details.dealName,setCrmDealName=(dealName:string)=>onChange({customerDetails:{...details,dealName}});
 const setCustomerField=(field:'customer'|'name'|'customerId'|'phone'|'email'|'salesRep',value:string)=>field==='customer'?onChange({customer:value}):field==='name'?onChange({contact:value}):onChange({customerDetails:{...details,[field]:value}});
 const [salesRepOpen,setSalesRepOpen]=useState(false),[addingSalesRep,setAddingSalesRep]=useState(false),[newSalesRep,setNewSalesRep]=useState('');
 const salesRepMenuRef=useRef<HTMLDivElement|null>(null);
 const salesRepresentatives=useMemo(()=>{const current=customer.salesRep.trim();return current&&!SALES_REPRESENTATIVES.includes(current)?[...SALES_REPRESENTATIVES,current]:SALES_REPRESENTATIVES;},[customer.salesRep]);
 useEffect(()=>{if(!salesRepOpen)return;const close=(event:MouseEvent)=>{if(!salesRepMenuRef.current?.contains(event.target as Node)){setSalesRepOpen(false);setAddingSalesRep(false);}};document.addEventListener('mousedown',close);return()=>document.removeEventListener('mousedown',close);},[salesRepOpen]);
 const addSalesRepresentative=()=>{const rep=newSalesRep.replace(/\s+/g,' ').trim();if(!rep)return;setCustomerField('salesRep',rep);setNewSalesRep('');setAddingSalesRep(false);setSalesRepOpen(false);};
 return <div className="max-w-6xl space-y-3 pt-3">
            {/* -- SALES REPRESENTATIVE -- */}
            <section aria-label="Sales Representative" className="worksheet-subsection surface relative z-10 overflow-visible project-field-group bg-white">
            <SubsectionHeader label="Sales Representative" tone="gold" />
            <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">
              <div>
                <FieldLabel>Brand</FieldLabel>
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Brand">
                  {BRANDS.map((b) => (
                    <label
                      key={b.id}
                      className={`flex h-9 min-w-0 items-center gap-2 rounded border border-transparent px-2.5 text-left text-[0.68rem] font-medium transition-[color,background-color,border-color,box-shadow] ${
                        selectedBrand === b.id
                          ? "bg-red-50/60 text-zinc-950"
                          : "bg-transparent text-zinc-600 hover:bg-zinc-50"
                      }`}
                    >
                      <input type="radio" name="bulk-project-brand" aria-label={b.label} aria-checked={selectedBrand===b.id} checked={selectedBrand===b.id} onChange={()=>setSelectedBrand(b.id)} className="accent-primary size-3.5 accent-primary shrink-0"/>
                      <span className="min-w-0 truncate">{b.label}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div ref={salesRepMenuRef} className="relative">
                <FieldLabel>Sales Representative</FieldLabel>
                <button
                  type="button"
                  onClick={() => setSalesRepOpen(value => !value)}
                  aria-haspopup="listbox"
                  aria-expanded={salesRepOpen}
                  className={`worksheet-field-trigger ${manualInputCls} flex items-center justify-between gap-3 text-left`}
                >
                  <span className="truncate">{customer.salesRep || "Justin Jordan"}</span>
                  <ChevronDown size={14} className={`shrink-0 text-zinc-500 transition-transform ${salesRepOpen ? "rotate-180" : ""}`} />
                </button>
                {salesRepOpen && (
                  <div className="absolute left-0 right-0 top-[3.75rem] z-40 overflow-hidden rounded-md border border-zinc-200 bg-white shadow-xl">
                    {!addingSalesRep ? (
                      <>
                        <div role="listbox" aria-label="Sales representatives" className="p-1.5">
                          {salesRepresentatives.map(rep => (
                            <button
                              key={rep}
                              type="button"
                              role="option"
                              aria-selected={customer.salesRep === rep}
                              onClick={() => { setCustomerField("salesRep", rep); setSalesRepOpen(false); }}
                              className="flex h-9 w-full items-center justify-between rounded px-2.5 text-left text-xs text-zinc-700 hover:bg-zinc-50"
                            >
                              {rep}
                              {customer.salesRep === rep && <Check size={14} className="text-[#e8473f]" />}
                            </button>
                          ))}
                        </div>
                        <div className="border-t border-zinc-100 p-1.5">
                          <button type="button" onClick={() => setAddingSalesRep(true)} className="flex h-9 w-full items-center gap-2 rounded px-2.5 text-xs font-semibold text-[#d63f38] hover:bg-red-50">
                            <Plus size={14} /> Add Rep
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="space-y-2 p-3">
                        <FieldLabel>Representative Name</FieldLabel>
                        <TextInput aria-label="Representative Name" value={newSalesRep} onChange={event => setNewSalesRep(event.target.value)} onKeyDown={event => { if (event.key === "Enter") addSalesRepresentative(); }} autoFocus className={manualInputCls} />
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => setAddingSalesRep(false)} className="h-8 rounded-md border border-zinc-200 px-3 text-xs font-medium text-zinc-600">Cancel</button>
                          <button type="button" onClick={addSalesRepresentative} disabled={!newSalesRep.trim()} className="h-8 rounded-md bg-[#e8473f] px-3 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">Add Rep</button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
            </section>

            {/* -- CUSTOMER INFO -- */}
            <section aria-label="Customer Details" className="worksheet-subsection surface overflow-hidden project-field-group bg-white">
            <SubsectionHeader label="Customer Details" tone="coral" />
            <div className="grid grid-cols-1 gap-x-6 gap-y-3 p-4 sm:grid-cols-2">
              <div className="min-w-0 space-y-2">
              <div>
                <FieldLabel>Account Name</FieldLabel>
                <TextInput type="text" aria-label="Bulk Account Name" value={customer.customer} onChange={event => setCustomerField("customer", event.target.value)} className={manualInputCls} />
              </div>
              <div>
                <FieldLabel>Deal Name</FieldLabel>
                <TextInput type="text" aria-label="Bulk Deal Name" value={crmDealName} onChange={event => setCrmDealName(event.target.value)} className={manualInputCls} />
                <div className="mt-2"><DealSearchInput fieldClassName={`worksheet-field-trigger ${manualInputCls} flex items-center justify-between gap-2 text-left`} binding={{dealId:details.crmDealId,customerName:worksheet.customer,accountId:details.crmAccountId,contactId:details.crmContactId,dealName:details.crmDealId?`Linked: ${details.dealName||details.crmDealId}`:'Link a CRM deal',onSelect:deal=>onChange({customerDetails:{...details,dealName:deal.dealName,crmDealId:deal.dealId,crmAccountId:deal.accountId||'',crmContactId:deal.contactId||''}})}}/></div>
              </div>
              </div>
              <div className="min-w-0 space-y-2">
              <div>
                <FieldLabel>Customer ID</FieldLabel>
                <TextInput type="text" aria-label="Bulk Customer ID" value={customer.customerId}
                  onChange={e => setCustomerField("customerId", e.target.value)}
                  className={inputCls} />
              </div>
              <div>
                <FieldLabel>Contact Name</FieldLabel>
                <TextInput type="text" aria-label="Bulk Contact Name" value={customer.name}
                  onChange={e => setCustomerField("name", e.target.value)}
                  className={inputCls} />
              </div>
              <div>
                <FieldLabel>Phone</FieldLabel>
                <TextInput type="text" aria-label="Bulk Phone" value={customer.phone}
                  onChange={e => setCustomerField("phone", e.target.value)}
                  className={inputCls} />
              </div>
              <div>
                <FieldLabel>Email</FieldLabel>
                <TextInput type="text" aria-label="Bulk Email" value={customer.email}
                  onChange={e => setCustomerField("email", e.target.value)}
                  className={inputCls} />
              </div>
              </div>
            </div>
            </section>


 </div>;
}

