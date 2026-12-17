import {useEffect} from 'react';
import {toast} from 'sonner';
export default function ToastFeedback({message,error=false}:{message:string;error?:boolean}){useEffect(()=>{const id=error?toast.error(message):toast.success(message);return()=>{toast.dismiss(id);};},[message,error]);return null;}
