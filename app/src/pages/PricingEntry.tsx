import {Button} from '@/components/ui/button';
import {pricingWorkflowTarget,shouldShowPricingChoice} from '@/lib/crmLaunch';
import {StatusBadge} from "@/components/design-system/controls";
import { Link, useNavigate } from "react-router-dom";
import { Package, Factory, ArrowRight } from "lucide-react";
import Home from "./Home";
import logo from "@/assets/JDI_Distribution_Logo.png";
import { isCatalystDevelopmentEnvironment } from "@/lib/api";

export default function PricingEntry({ chooser = false }: { chooser?: boolean }) {
  const navigate = useNavigate();
  const customer=sessionStorage.getItem("jdi_pricing_mode")==="customer";
  if (!shouldShowPricingChoice(chooser,customer,window.location.search,window.location.hash)) return <Home />;
  return <div className="min-h-screen bg-zinc-50 p-5 sm:p-10"><header className="mx-auto flex max-w-5xl items-center justify-between gap-3"><img src={logo} alt="JDI Distribution" className="h-10" /><div className="flex items-center gap-3">{isCatalystDevelopmentEnvironment() && <StatusBadge status="error">Development</StatusBadge>}<Link to="/saved-quotes" className="text-sm font-semibold text-zinc-600 hover:text-zinc-950">Saved quotes</Link></div></header><main className="mx-auto max-w-4xl py-16"><p className="text-xs font-semibold uppercase tracking-widest text-[#e8473f]">JDI Pricing</p><h1 className="mt-3 text-3xl font-semibold text-zinc-950">What are you pricing?</h1><p className="mt-3 text-sm text-zinc-500">Choose the workflow that fits your order.</p><div className="mt-8 grid gap-5 sm:grid-cols-2">{[{id:"bulk",title:"Bulk",description:"Price multiple SKUs by weight or package, with product packaging, quantity tiers, and target margins.",icon:Package},{id:"customer",title:"Customer project",description:"Build a customer quote with materials, production, packaging, distribution, and project economics.",icon:Factory}].map(option=><Button variant="outline" key={option.id} aria-label={`Choose ${option.title}`} onClick={()=>{sessionStorage.setItem("jdi_pricing_mode",option.id);navigate(pricingWorkflowTarget(option.id as "customer"|"bulk",window.location.search,window.location.hash));}} className="group h-auto flex-col items-start whitespace-normal p-6 text-left"><option.icon size={26} className="text-[#e8473f]"/><h3 className="mt-6 text-xl font-semibold">{option.title}</h3><p className="mt-3 min-h-16 text-sm leading-6 text-zinc-500">{option.description}</p><span className="mt-6 flex items-center gap-2 text-sm font-semibold text-[#e8473f]">Continue<ArrowRight size={16}/></span></Button>)}</div></main></div>;
}
