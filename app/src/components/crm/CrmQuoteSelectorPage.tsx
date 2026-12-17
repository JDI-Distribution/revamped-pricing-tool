import { CalendarDays, FileText, LoaderCircle, MoveRight } from "lucide-react";
import logo from "@/assets/JDI_Distribution_Logo.png";

export type CrmQuoteChoice = {
  id: string;
  quoteName: string;
  crmQuoteId: string;
  crmQuoteNumber: string;
  createdAt: string;
  modifiedAt: string;
  approvalStatus: string;
  companyName: string;
  contactName: string;
  modifiedByName: string;
  modifiedByEmail: string;
  editable: boolean;
  unavailableReason: string;
};

type Props = {
  loading: boolean;
  dealName?: string;
  quotes: CrmQuoteChoice[];
  error?: string | null;
  onSelect: (quote: CrmQuoteChoice) => void;
};

function formatDate(value: string) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function CrmQuoteSelectorPage({ loading, dealName, quotes, error, onSelect }: Props) {
  return (
    <main className="min-h-screen bg-[#f5f7fa] text-zinc-950">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center px-5 md:px-8">
          <img src={logo} alt="JDI Distribution" className="h-9 w-auto object-contain" />
        </div>
      </header>

      <section className="surface mx-auto w-full max-w-3xl px-5 py-10 md:px-8 md:py-14">
        <div className="border-b border-gray-300 pb-5">
          <div className="text-[0.65rem] font-bold uppercase tracking-widest text-[#1f74b7]">Edit Quote</div>
          <h1 className="mt-1 text-2xl font-semibold text-zinc-950">Select a quote to continue</h1>
          <p className="mt-2 text-sm text-zinc-600">
            {dealName ? `Quotes associated with ${dealName}.` : "Quotes associated with this CRM deal."}
          </p>
        </div>

        {loading ? (
          <div className="flex min-h-64 flex-col items-center justify-center text-sm text-zinc-600">
            <LoaderCircle className="mb-3 h-6 w-6 animate-spin text-[#1f74b7]" aria-hidden="true" />
            Finding quotes...
          </div>
        ) : error ? (
          <div className="mt-6 border-l-4 border-red-500 bg-white px-5 py-4 shadow-sm">
            <div className="font-semibold text-red-800">Quotes could not be loaded</div>
            <p className="mt-1 text-sm text-zinc-600">{error}</p>
          </div>
        ) : quotes.length === 0 ? (
          <div className="mt-6 border border-gray-200 bg-white px-6 py-8 text-center shadow-sm">
            <FileText className="mx-auto h-7 w-7 text-zinc-400" aria-hidden="true" />
            <div className="mt-3 font-semibold">No quotes found</div>
            <p className="mx-auto mt-1 max-w-md text-sm text-zinc-600">
              This deal does not have any related CRM Quotes yet.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-3">
            {quotes.map(quote => (
              <button
                key={quote.crmQuoteId}
                type="button"
                disabled={!quote.editable}
                onClick={() => quote.editable && onSelect(quote)}
                title={!quote.editable ? quote.unavailableReason : undefined}
                className={`group grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-5 rounded-md border bg-white px-5 py-4 text-left shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-blue-300 ${quote.editable ? "border-gray-200 hover:border-blue-300 hover:bg-blue-50/40" : "cursor-not-allowed border-gray-200 opacity-65"}`}
              >
                <span className="min-w-0">
                  <span className="block break-words text-sm font-semibold text-zinc-950">{quote.quoteName}</span>
                  <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
                    {quote.crmQuoteNumber && <span>CRM #{quote.crmQuoteNumber}</span>}
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                      Modified {formatDate(quote.modifiedAt || quote.createdAt)}
                    </span>
                    {quote.modifiedByName && <span>By {quote.modifiedByName}</span>}
                    {quote.companyName && <span>{quote.companyName}</span>}
                    {quote.contactName && <span>{quote.contactName}</span>}
                  </span>
                  {quote.approvalStatus && (
                    <span className="mt-2 inline-flex rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[0.65rem] font-semibold text-blue-700">
                      {quote.approvalStatus}
                    </span>
                  )}
                  {!quote.editable && (
                    <span className="mt-2 block text-[0.68rem] font-medium text-amber-700">{quote.unavailableReason}</span>
                  )}
                </span>
                <span className={`inline-flex h-9 items-center gap-2 rounded-md px-4 text-xs font-semibold ${quote.editable ? "bg-[#1f74b7] text-white group-hover:bg-[#195f96]" : "bg-gray-200 text-zinc-500"}`}>
                  {quote.editable ? "Open" : "Unavailable"}
                  {quote.editable && <MoveRight className="h-4 w-4" aria-hidden="true" />}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
