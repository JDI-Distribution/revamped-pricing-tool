import {Boxes,Factory,FileText,Layers3,PackageCheck,Receipt,SlidersHorizontal,type LucideIcon} from 'lucide-react';
export const SECTION_ICONS:Record<string,LucideIcon>={
 'section-project-info':FileText,'section-cpo':Boxes,'bulk-packaging':PackageCheck,
 'bulk-quantity-tiers':SlidersHorizontal,'section-processes':Factory,
 'section-packaging-summary':PackageCheck,'section-palletization':Layers3,
 'section-additional-costs':Receipt,'section-price-adjustment':SlidersHorizontal,
};
const titleIds:Record<string,string>={
 'Project Inputs':'section-project-info','Project Inputs and Schedule':'section-project-info',
 'Purchasing and Materials':'section-cpo','Packaging Structure':'bulk-packaging',
 'Quantity Tiers and Pricing':'bulk-quantity-tiers','Production':'section-processes',
 'Post-Production':'section-packaging-summary','Distribution':'section-palletization',
 'Additional Costs and Fees':'section-additional-costs','Production & Other Charges':'section-additional-costs',
 'Economics and Summary':'section-price-adjustment',
};
export const mainSectionIcon=(title:string)=>SECTION_ICONS[titleIds[title]];
