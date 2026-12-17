import type { DistributionCharge, PackagingLevel, ProjectFormData } from "./types";

const nonnegative = (value: unknown) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, number) : 0;
};

export const isDistributionRow = (label: string) => label === "Pallets & Fees" || label.startsWith("Distribution - ");

export function distributionFinishedUnits(formData: Pick<ProjectFormData, "ppuDenominator">, levels: PackagingLevel[]) {
  return nonnegative(levels[0]?.cpoRequiredQty) || nonnegative(levels[0]?.units) || nonnegative(formData.ppuDenominator);
}

export function calculateDistributionCharges(charges: DistributionCharge[] | undefined, finishedUnits: number) {
  const names = (charges ?? []).map(charge => charge.description.trim() || "Manual Charge");
  return (charges ?? []).map((charge, index) => {
    const quantity = charge.basis === "per_unit" ? nonnegative(finishedUnits) : 1;
    const amount = nonnegative(charge.amount);
    const markup = 0;
    const ourCost = amount * quantity;
    return {
      ...charge, amount, markup, quantity, ourCost,
      sellingPrice: ourCost,
      label: `Distribution - ${names[index]}${names.filter(name => name === names[index]).length > 1 ? ` (${index + 1})` : ""}`,
    };
  });
}
