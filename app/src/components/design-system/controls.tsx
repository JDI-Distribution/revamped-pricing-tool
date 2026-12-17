import {isValidElement,forwardRef,type ReactNode,type ButtonHTMLAttributes,type InputHTMLAttributes,type SelectHTMLAttributes,type TableHTMLAttributes,type TextareaHTMLAttributes} from 'react';
import {Loader2} from 'lucide-react';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Select,SelectTrigger,SelectValue,SelectContent,SelectGroup,SelectItem} from '@/components/ui/select';
import {NativeSelect} from '@/components/ui/native-select';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Table} from '@/components/ui/table';
import {cn} from '@/lib/utils';
/** Native contracts preserve decimal buffers, refs, paste and caret behavior. */
export const TextInput=forwardRef<HTMLInputElement,InputHTMLAttributes<HTMLInputElement>>(({className,...props},ref)=><Input {...props} ref={ref} className={cn('worksheet-input',className)}/>);
TextInput.displayName='TextInput';
export const TextArea=forwardRef<HTMLTextAreaElement,TextareaHTMLAttributes<HTMLTextAreaElement>>(({className,...props},ref)=><Textarea {...props} ref={ref} className={className}/>);
TextArea.displayName='TextArea';
export const SelectInput=forwardRef<HTMLSelectElement,SelectHTMLAttributes<HTMLSelectElement>>(({className,size,...props},ref)=><NativeSelect {...props} ref={ref} size={size&&size<2?'sm':'default'} wrapperClassName={cn('worksheet-select-wrap',className?.includes('w-full')?'w-full':'')} className={cn('worksheet-select',className)}/>);
SelectInput.displayName='SelectInput';
type ActionButtonProps=Omit<ButtonHTMLAttributes<HTMLButtonElement>,'color'> & {tone?:'default'|'primary'|'dashed'|'text'|'link'|'danger';shape?:'default'|'circle'|'round';size?:'small'|'medium'|'large';icon?:ReactNode;iconPlacement?:'start'|'end';loading?:boolean;variant?:'outlined'|'dashed'|'solid'|'filled'|'text'|'link';color?:'default'|'primary'|'danger'|'blue';block?:boolean};
export const ActionButton=forwardRef<HTMLButtonElement,ActionButtonProps>(function ActionButton({type='button',tone='default',children,className,icon,iconPlacement='start',shape='default',size='medium',loading=false,variant,color,block,disabled,...props},ref){
 const iconOnly=isValidElement<{size?:number}>(children)&&children.props.size!==undefined;
 const appearance=tone==='link'||variant==='link'?'link':tone==='text'||variant==='text'||(iconOnly&&tone==='default')?'ghost':tone==='primary'||color==='primary'?'default':tone==='danger'||color==='danger'?'destructive':variant==='filled'?'secondary':'outline';
 return <Button {...props} ref={ref} type={type} disabled={disabled||loading} aria-busy={loading||undefined} variant={appearance} size={shape==='circle'||iconOnly?'icon-sm':size==='small'?'sm':size==='large'?'lg':'default'} className={cn('pricing-action',{'border-dashed':tone==='dashed'||variant==='dashed','rounded-full':shape==='round','w-full':block},className)}>{loading?<Loader2 className="size-3.5 animate-spin" aria-hidden="true"/>:iconPlacement==='start'?icon:null}{children}{!loading&&iconPlacement==='end'?icon:null}</Button>;
});
export function ChoiceSelect({options,value,onChange,className,size='medium',...props}:Omit<SelectHTMLAttributes<HTMLSelectElement>,'value'|'onChange'|'size'|'children'> & {options:Array<{value:string;label:ReactNode;disabled?:boolean}>;value:string;onChange:(value:string)=>void;size?:'small'|'medium'}){
 return <Select value={value} onValueChange={onChange} disabled={props.disabled} name={props.name} required={props.required}><SelectTrigger style={props.style} aria-invalid={props['aria-invalid']} id={props.id} aria-label={props['aria-label']} title={props.title} className={cn(size==='small'&&'h-8',className)}><SelectValue/></SelectTrigger><SelectContent><SelectGroup>{options.map(o=><SelectItem key={o.value} value={o.value} disabled={o.disabled}>{o.label}</SelectItem>)}</SelectGroup></SelectContent></Select>;

}
export function WorksheetTable({className,...props}:TableHTMLAttributes<HTMLTableElement>){return <Table {...props} unwrapped className={cn('worksheet-table',className)}/>;}
export function StatusBadge({children,status,className}:{children:ReactNode;status?:string;className?:string}){return <Badge variant="outline" data-status={status} className={cn('status-badge',className)}>{children}</Badge>;}
