import {ActionButton} from "@/components/design-system/controls";
import { createContext, useContext, useEffect, useState, ReactNode } from "react";

type RequiredState = Record<string, boolean>; // sectionId -> true means "not required"

interface SectionRequiredCtx {
  notRequired: RequiredState;
  toggle: (id: string) => void;
}

const Ctx = createContext<SectionRequiredCtx | null>(null);
const STORAGE_KEY = "jdi_section_not_required";

export function SectionRequiredProvider({ children }: { children: ReactNode }) {
  const [notRequired, setNotRequired] = useState<RequiredState>(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    } catch {
      return {};
    }
  });
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notRequired));
  }, [notRequired]);
  const toggle = (id: string) =>
    setNotRequired(prev => ({ ...prev, [id]: !prev[id] }));
  return <Ctx.Provider value={{ notRequired, toggle }}>{children}</Ctx.Provider>;
}

export function useSectionRequired() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useSectionRequired must be used inside SectionRequiredProvider");
  return ctx;
}

/** Drop-in toggle badge for section headers */
export function RequiredToggle({ sectionId }: { sectionId: string }) {
  const { notRequired, toggle } = useSectionRequired();
  const isNotRequired = !!notRequired[sectionId];
  return (
    <div className="required-toggle inline-flex flex shrink-0 items-center gap-1 bg-zinc-100 p-0.5 text-[0.65rem] font-medium">
      <ActionButton tone="text"
        type="button"
        onClick={() => !isNotRequired || toggle(sectionId)}
        aria-pressed={!isNotRequired}
        className={`rounded-none border-b-2 px-3 py-1 ${!isNotRequired ? "border-[#e8473f] bg-white text-zinc-900" : "border-transparent text-zinc-500 hover:text-zinc-900"}`}
      >
        Required
      </ActionButton>
      <ActionButton tone="text"
        type="button"
        onClick={() => isNotRequired || toggle(sectionId)}
        aria-pressed={isNotRequired}
        className={`rounded-none border-b-2 px-3 py-1 ${isNotRequired ? "border-[#e8473f] bg-white text-zinc-900" : "border-transparent text-zinc-500 hover:text-zinc-900"}`}
      >
        Not Required
      </ActionButton>
    </div>
  );
}
