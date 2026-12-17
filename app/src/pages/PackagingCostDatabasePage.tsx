import { useCallback, useEffect, useState } from "react";
import { PackagingCostDatabaseModal } from "@/components/project/ProjectDetails";
import {
  fetchPackagingCostAudit,
  fetchPackagingCostItems,
  PackagingCostAuditEntry,
  PackagingCostItem,
} from "@/lib/packagingCostDatabase";

export default function PackagingCostDatabasePage() {
  const [items, setItems] = useState<PackagingCostItem[]>([]);
  const [audit, setAudit] = useState<PackagingCostAuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const loadDatabase = useCallback(async (force=false) => {
    setLoading(true);
    setLoadError("");
    try {
      const [nextItems, nextAudit] = await Promise.all([
        fetchPackagingCostItems({force}),
        fetchPackagingCostAudit({force}),
      ]);
      setItems(nextItems);
      setAudit(nextAudit);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load the Packaging Cost Database");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDatabase();
  }, [loadDatabase]);

  if (loading || loadError) {
    return (
      <main className="min-h-screen bg-[#f3f5f7] flex items-center justify-center px-4">
        <div className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-5 shadow-lg">
          <h1 className="text-base font-bold text-zinc-950">Packaging Cost Database</h1>
          <p className={`mt-2 text-sm ${loadError ? "text-red-700" : "text-zinc-600"}`}>
            {loadError || "Loading purchasing data..."}
          </p>
          {loadError && (
            <button
              type="button"
              onClick={() => void loadDatabase(true)}
              className="mt-4 h-9 rounded-md bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800"
            >
              Try Again
            </button>
          )}
        </div>
      </main>
    );
  }

  return (
    <PackagingCostDatabaseModal
      items={items}
      setItems={setItems}
      audit={audit}
      setAudit={setAudit}
      onClose={() => undefined}
      standalone
    />
  );
}
