import {ActionButton} from "@/components/design-system/controls";
import {useId,type ReactNode} from "react";
import {mainSectionIcon} from '@/components/design-system/sectionNavigation';
import { ChevronDown, ChevronUp } from "lucide-react";

export default function MainSectionHeader({ title, open, onToggle, actions, badge }: {
  title: string;
  open?: boolean;
  onToggle?: () => void;
  actions?: ReactNode;
  badge?: ReactNode;
}) {
  const headingId=useId(),Icon=mainSectionIcon(title);
  return (
    <div id={`heading-${headingId}`} data-sidebar-label={title} data-main-section-header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-muted px-4 py-3">
      <h2 className="text-sm font-semibold min-w-0 text-base font-semibold leading-6 text-foreground">
        {onToggle ? (
          <ActionButton tone="text" onClick={onToggle} aria-expanded={open} className="group flex h-auto items-center gap-2 p-0 text-left text-base font-semibold">
            {Icon&&<Icon size={16} className="shrink-0 text-zinc-500" aria-hidden="true"/>}<span className="text-[15px] font-semibold">{title}</span>
            {open ? <ChevronUp size={14} className="shrink-0 text-zinc-500 group-hover:text-[#e8473f]" /> : <ChevronDown size={14} className="shrink-0 text-zinc-500 group-hover:text-[#e8473f]" />}
          </ActionButton>
        ) : <span className="flex items-center gap-2">{Icon&&<Icon size={16} className="shrink-0 text-zinc-500" aria-hidden="true"/>}{title}</span>}
      </h2>
      {badge}
      {actions && <div className="ml-auto flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
