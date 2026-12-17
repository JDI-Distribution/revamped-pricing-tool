import AssortmentCostNotice from "./AssortmentCostNotice";
import {TextMorph} from "@/components/motion-primitives/text-morph";
import {WorksheetTable} from "@/components/design-system/controls";
﻿import { useProject } from "@/lib/ProjectContext";

const fmt  = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtN = (n: number, dec = 0) => n.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });

export default function CoPackingSummaryPanel() {
  const { coPackingResults, coPackingTotals } = useProject();
  const { totalOur, totalCustomer, margin } = coPackingTotals;

  const thCls = "text-[0.55rem] font-semibold text-zinc-600 uppercase tracking-widest text-right pb-2 px-2";
  const tdCls = "text-xs text-right px-2 py-1.5 text-zinc-800 tabular-nums";
  const tdLbl = "text-xs px-2 py-1.5 text-zinc-700";

  const marginColor =
    margin >= 35 ? "text-green-600" :
    margin >= 25 ? "text-amber-500" :
    "text-red-500";

  return (
    <div className="p-4 space-y-4">
      <AssortmentCostNotice coPacking />
      {/* Line items */}
      <div>
        <p className="text-[0.6rem] font-bold uppercase tracking-widest text-zinc-600 mb-2">Cost Breakdown</p>
        <WorksheetTable className="w-full border-collapse">
          <thead>
            <tr className="border-b border-gray-100">
              <th className="text-left text-[0.55rem] font-semibold text-zinc-600 uppercase tracking-widest pb-2 px-2">Line Item</th>
              <th className={thCls}>Qty</th>
              <th className={thCls}>Project Cost</th>
              <th className={thCls}>Price</th>
              <th className={thCls}>PPU</th>
            </tr>
          </thead>
          <tbody>
            {coPackingResults.map((r, i) => (
              <tr key={i} className="border-b border-gray-50 hover:bg-gray-50/50">
                <td className={tdLbl}>
                  <p className="font-medium text-zinc-900"><TextMorph>{r.label}</TextMorph></p>
                  {r.description && <p className="text-[0.6rem] text-zinc-600">{r.description}</p>}
                </td>
                <td className={tdCls}><TextMorph>{fmtN(r.deliveredQty)}</TextMorph></td>
                <td className={tdCls}><TextMorph>{fmt(r.ourCost)}</TextMorph></td>
                <td className={tdCls}><TextMorph>{fmt(r.customerPrice)}</TextMorph></td>
                <td className={tdCls}><TextMorph>{fmt(r.ppu)}</TextMorph></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-gray-200 font-semibold">
              <td className="px-2 py-2 text-xs text-zinc-950">Total</td>
              <td />
              <td className="text-xs text-right px-2 py-2 tabular-nums text-zinc-800"><TextMorph>{fmt(totalOur)}</TextMorph></td>
              <td className="text-xs text-right px-2 py-2 tabular-nums text-zinc-950"><TextMorph>{fmt(totalCustomer)}</TextMorph></td>
              <td />
            </tr>
          </tfoot>
        </WorksheetTable>
      </div>

      {/* Margin summary */}
      <div className="border border-gray-100 rounded-lg p-3 grid grid-cols-3 gap-3">
        <div className="text-center">
          <p className="text-[0.55rem] font-semibold text-zinc-600 uppercase tracking-widest mb-0.5">Project Cost</p>
          <p className="text-sm font-bold text-zinc-900"><TextMorph>{fmt(totalOur)}</TextMorph></p>
        </div>
        <div className="text-center border-x border-gray-100">
          <p className="text-[0.55rem] font-semibold text-zinc-600 uppercase tracking-widest mb-0.5">Revenue</p>
          <p className="text-sm font-bold text-zinc-900"><TextMorph>{fmt(totalCustomer)}</TextMorph></p>
        </div>
        <div className="text-center">
          <p className="text-[0.55rem] font-semibold text-zinc-600 uppercase tracking-widest mb-0.5">Margin</p>
          <p className={`text-sm font-bold ${marginColor}`}><TextMorph>{margin.toFixed(1)}</TextMorph>%</p>
        </div>
      </div>
    </div>
  );
}
