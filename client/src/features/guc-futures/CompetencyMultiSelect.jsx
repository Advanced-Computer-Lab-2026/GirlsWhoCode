import { useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';

export function CompetencyMultiSelect({
  label,
  hint,
  competencies = [],
  selectedKeys = [],
  onChange,
}) {
  const [query, setQuery] = useState('');

  const byKey = useMemo(
    () => new Map(competencies.map((item) => [item.key, item])),
    [competencies],
  );

  const activeCompetencies = useMemo(
    () => competencies.filter((item) => !item.retiredAt),
    [competencies],
  );

  const filteredActive = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return activeCompetencies;
    return activeCompetencies.filter(
      (item) => item.key.toLowerCase().includes(q)
        || item.label.toLowerCase().includes(q)
        || item.category.toLowerCase().includes(q),
    );
  }, [activeCompetencies, query]);

  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);

  function toggleKey(key) {
    if (selectedSet.has(key)) {
      onChange(selectedKeys.filter((item) => item !== key));
    } else {
      onChange([...selectedKeys, key]);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="gfs-field-label">{label}</span>
        {hint && <span className="text-[11px] text-[#786050]">{hint}</span>}
      </div>

      {selectedKeys.length > 0 && (
        <div className="flex flex-wrap gap-1.5 rounded-lg border border-[#d8c7ae] bg-[#fff8ea] p-2">
          {selectedKeys.map((key) => {
            const def = byKey.get(key);
            const isRetired = Boolean(def?.retiredAt);
            return (
              <span
                key={key}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold ${
                  isRetired
                    ? 'border-[#cfa04e] bg-[#fdf3d9] text-[#8a5a14]'
                    : 'border-[#9cb394] bg-[#ebf3e8] text-[#2d4527]'
                }`}
              >
                <span className="gfs-mono">{key}</span>
                {def?.label && <span className="font-normal text-[#5a4336]">· {def.label}</span>}
                {isRetired && <span className="rounded bg-[#8a5a14]/15 px-1 text-[10px]">Retired (preserved)</span>}
                <button
                  type="button"
                  onClick={() => toggleKey(key)}
                  aria-label={`Remove ${key}`}
                  className="ml-0.5 rounded p-0.5 hover:bg-[#2c201b]/10"
                >
                  <X size={11} />
                </button>
              </span>
            );
          })}
        </div>
      )}

      <div className="rounded-lg border border-[#d8c7ae] bg-[#fffdf7] p-2.5">
        <div className="relative">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#786050]" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter active controlled competencies by key, label, or category…"
            className="w-full py-1.5 pl-8 pr-3 text-xs"
          />
        </div>

        {activeCompetencies.length === 0 ? (
          <p className="mt-2 text-xs text-[#786050]">
            No active controlled competencies exist yet. Define them under the Controlled Competencies tab first.
          </p>
        ) : filteredActive.length === 0 ? (
          <p className="mt-2 text-xs text-[#786050]">No active competencies match “{query}”.</p>
        ) : (
          <div className="mt-2 flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pr-1">
            {filteredActive.map((item) => {
              const selected = selectedSet.has(item.key);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => toggleKey(item.key)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition ${
                    selected
                      ? 'border-[#3f523a] bg-[#506047] font-semibold text-[#fffdf7]'
                      : 'border-[#d8c7ae] bg-[#fffaf0] text-[#2c201b] hover:border-[#6d4432]'
                  }`}
                >
                  {selected && <Check size={12} />}
                  <span className="gfs-mono text-[11px]">{item.key}</span>
                  <span className={selected ? 'text-[#eef4ec]' : 'text-[#786050]'}>— {item.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
