import { useState } from "react";

function OriginalReference({ label, value }) {
  const [copyStatus, setCopyStatus] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopyStatus("Copied");
    } catch {
      setCopyStatus("Copy unavailable. Select the reference to copy it.");
    }
  }

  return (
    <div className="grid gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <code className="break-all text-xs">{value}</code>
      <button type="button" className="justify-self-start py-1 text-xs underline" onClick={copy}
        aria-label={`Copy ${label.toLowerCase()}`}>
        Copy
      </button>
      {copyStatus && <span className="text-xs" role="status">{copyStatus}</span>}
    </div>
  );
}

export default function SettlementReference({ record }) {
  const { transactionReference, deferredChargeReference, settlementCode } = record;
  if (!transactionReference && !deferredChargeReference) return "—";

  return (
    <details onClick={(event) => event.stopPropagation()}>
      <summary
        className="w-fit cursor-pointer list-none whitespace-nowrap font-semibold underline underline-offset-2"
        aria-label={settlementCode ? `${settlementCode} · Original settlement reference` : undefined}
        title="Toggle original settlement reference"
      >
        {settlementCode ?? "Show original"}
      </summary>
      <div className="grid gap-2 pt-2">
        {transactionReference && <OriginalReference label="Transaction reference" value={transactionReference} />}
        {deferredChargeReference && <OriginalReference label="Deferred charge reference" value={deferredChargeReference} />}
      </div>
    </details>
  );
}
