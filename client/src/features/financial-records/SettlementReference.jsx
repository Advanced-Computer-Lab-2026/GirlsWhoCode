import { useState } from "react";
import { Check, Copy } from "lucide-react";
import ContextNotePopover from "../../components/shared/ContextNotePopover.jsx";

function OriginalReference({ label, value, showLabel }) {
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
    <div className="acl-reference-value">
      {showLabel && <span className="acl-reference-value__label">{label}</span>}
      <div className="acl-reference-value__row">
        <code>{value}</code>
        <button type="button" className="acl-reference-value__copy" onClick={copy}
          title={copyStatus === "Copied" ? "Copied" : `Copy ${label.toLowerCase()}`}
          aria-label={`Copy ${label.toLowerCase()}`}>
          {copyStatus === "Copied" ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
        </button>
      </div>
      <span className={copyStatus === "Copied" ? "sr-only" : "acl-reference-value__error"} role="status">{copyStatus}</span>
    </div>
  );
}

export default function SettlementReference({ record }) {
  const { transactionReference, deferredChargeReference, settlementCode } = record;
  if (!transactionReference && !deferredChargeReference) return "—";

  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      {settlementCode ?? "Original reference"}
      <ContextNotePopover
        compact
        title="Original settlement reference"
        label={`${settlementCode ?? "Settlement"} · Original settlement reference`}
        content={(
          <div className="acl-reference-list">
            {transactionReference && <OriginalReference label="Transaction reference" value={transactionReference} showLabel={Boolean(deferredChargeReference)} />}
            {deferredChargeReference && <OriginalReference label="Deferred charge reference" value={deferredChargeReference} showLabel={Boolean(transactionReference)} />}
          </div>
        )}
      />
    </span>
  );
}
