import { AlertTriangle } from "lucide-react";
import type { PriceAdjustmentValidation } from "@/lib/projectCostRows";

const money = (value: number) => value.toLocaleString("en-US", {
  style: "currency",
  currency: "USD",
});

const ppu = (value: number) => value.toLocaleString("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
});

interface InvalidPriceAdjustmentAlertProps {
  validation: PriceAdjustmentValidation;
  compact?: boolean;
}

export default function InvalidPriceAdjustmentAlert({
  validation,
  compact = false,
}: InvalidPriceAdjustmentAlertProps) {
  const increaseRequired = Math.max(0, validation.minimumPpu - validation.adjustedPpu);

  return (
    <div role="alert" className="border-red-300 bg-red-50 text-red-950">
      <div className={`flex items-start gap-2.5 ${compact ? "px-3 py-2.5" : "px-4 py-3"}`}>
        <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-700">
          <AlertTriangle size={14} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold">Adjusted PPU is too low</div>
          <div className="mt-0.5 text-[0.68rem] leading-4 text-red-800">
            Raw Material and first-level Packaging must both retain a positive customer price.
          </div>

          <div className={`mt-2 grid gap-px overflow-hidden rounded border border-red-200 bg-red-200 ${compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4"}`}>
            {[
              ["Requested PPU", ppu(validation.adjustedPpu)],
              ["Minimum PPU", ppu(validation.minimumPpu)],
              ["Requested Revenue", money(validation.adjustedRevenue)],
              ["Minimum Revenue", money(validation.minimumRevenue)],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-2.5 py-2">
                <div className="text-[0.55rem] font-semibold uppercase tracking-wider text-zinc-500">{label}</div>
                <div className="mt-0.5 text-xs font-bold text-zinc-950">{value}</div>
              </div>
            ))}
          </div>

          <div className="mt-2 rounded border border-red-200 bg-white px-2.5 py-2 text-[0.68rem] font-semibold text-red-800">
            Raise the adjusted PPU by at least <span className="font-bold text-red-950">{ppu(increaseRequired)}</span>, or reduce the underlying line-item prices.
          </div>
        </div>
      </div>
    </div>
  );
}
