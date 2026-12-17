import {ChoiceSelect} from "@/components/design-system/controls";
import {TextInput} from "@/components/design-system/controls";
import {useEffect,useRef,useState,type InputHTMLAttributes} from "react";
import {BULK_UOMS,bulkUomView} from "@/lib/bulkUom";
import type {BulkLine,BulkQuantityUnit} from "@/lib/bulkPricing";
/** Keep the user's edit buffer, including trailing decimal points, separate from converted values. */
export function BulkNumberInput({value,onValueChange,conversionKey="",...props}:Omit<InputHTMLAttributes<HTMLInputElement>,"value"|"onChange">&{value:string;onValueChange:(value:string)=>void;conversionKey?:string}){
  const [draft,setDraft]=useState(value),focused=useRef(false),key=useRef(conversionKey);
  useEffect(()=>{if(!focused.current||key.current!==conversionKey)setDraft(value);key.current=conversionKey;},[value,conversionKey]);
  return <TextInput {...props} type="text" inputMode="decimal" value={draft} onFocus={()=>{focused.current=true;}} onBlur={()=>{focused.current=false;setDraft(value);}} onChange={e=>{const raw=e.target.value;if(!/^-?\d*\.?\d*(?:[eE][+-]?\d*)?$/.test(raw))return;setDraft(raw);if(raw===""||Number.isFinite(Number(raw)))onValueChange(raw);}}/>;
}
export function BulkUomSelect({line,value,onChange,label,weightOnly=false,className=""}:{line:BulkLine;value:BulkQuantityUnit;onChange:(unit:BulkQuantityUnit)=>void;label:string;weightOnly?:boolean;className?:string}){

  return <ChoiceSelect style={{minWidth:80,maxWidth:'100%',width:className.includes('w-full')?'100%':'auto'}} aria-label={label} className={`min-w-16 max-w-full ${className}`} value={value} onChange={unit=>onChange(unit as BulkQuantityUnit)} options={BULK_UOMS.filter(unit=>!weightOnly||!["units","packages"].includes(unit)).map(unit=>({value:unit,label:unit==="units"?"Units":unit==="packages"?bulkUomView(line,unit).packageName:unit,disabled:!bulkUomView(line,unit).valid}))}/>;
}
