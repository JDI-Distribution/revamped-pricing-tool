import {createContext,useContext,useState,type ReactNode} from 'react';
import {useLocation,Link} from 'react-router-dom';
import {FilePenLine,ChartNoAxesCombined,FileText} from 'lucide-react';
export type Stage='build'|'review'|'proposal';
const StageContext=createContext<{stage:Stage;setStage:(stage:Stage)=>void}>({stage:'build',setStage:()=>{}});
export function WorkflowStageProvider({children}:{children:ReactNode}){const [stage,setStage]=useState<Stage>('build');return <StageContext.Provider value={{stage,setStage}}>{children}</StageContext.Provider>;}
export const useWorkflowStage=()=>useContext(StageContext);
export function StageSwitcher({bulk=false}:{bulk?:boolean}){
 const location=useLocation(),{stage,setStage}=useWorkflowStage();
 if(!bulk&&!['/','/customer-project','/quote'].includes(location.pathname))return null;
 const current=location.pathname==='/quote'&&stage==='build'?'review':stage;
 const stages=[['build','Build Quote',FilePenLine],['review','Executive Review',ChartNoAxesCombined],['proposal','Customer Proposal',FileText]] as const;
 return <nav className="quote-stages" aria-label="Quote destinations">{stages.map(([value,label,Icon])=>location.pathname==='/quote'&&value==='build'?<Link key={value} to={'/customer-project'+location.search} onClick={()=>setStage('build')}><Icon className="size-3.5" aria-hidden="true"/>{label}</Link>:<button key={value} type="button" aria-current={current===value?'step':undefined} onClick={()=>setStage(value)}><Icon className="size-3.5" aria-hidden="true"/>{label}</button>)}</nav>;
}
