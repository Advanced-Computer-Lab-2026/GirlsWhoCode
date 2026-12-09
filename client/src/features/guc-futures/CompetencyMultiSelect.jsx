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
        {hint && <span className="text-[11px] text-[#6d5446]">{hint}</span>}
      </div>

      {selectedKeys.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-2 border-[#d6c2a5] bg-[#f8efe0] p-2">
          {selectedKeys.map((key) => {
            const def = byKey.get(key);
            const isRetired = Boolean(def?.retiredAt);
            return (
              <span
                key={key}
                className={`inline-flex items-center gap-1.5 border-2 px-2 py-0.5 text-[11px] font-bold ${
                  isRetired
                    ? 'border-[#c48d32] bg-[#fdf3d9] text-[#593a0c]'
                    : 'border-[#55704e] bg-[#ebf3e8] text-[#283b24]'
                }`}
              >
                <span className="gfs-mono">{key}</span>
                {def?.label && <span className="font-semibold text-[#543b2e]">· {def.label}</span>}
                {isRetired && <span className="bg-[#dfa644] px-1 text-[10px] text-[#2c1c10]">Retired</span>}
                <button
                  type="button"
                  onClick={() => toggleKey(key)}
                  aria-label={`Remove ${key}`}
                  className="ml-0.5 p-0.5 hover:bg-[#322118]/10"
                >
                  <X size={11} />
                </button>
              </span>
            );
          })}
        </div>
      )}

      <div className="border-2 border-[#d6c2a5] bg-[#fffdf7] p-2.5">
        <div className="relative">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6d5446]" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter active skills by key, label, or category…"
            className="w-full py-1.5 pl-8 pr-3 text-xs"
          />
        </div>

        {activeCompetencies.length === 0 ? (
          <p className="mt-2 text-xs text-[#6d5446]">
            No active competencies exist yet. Create them in the Competencies section first.
          </p>
        ) : filteredActive.length === 0 ? (
          <p className="mt-2 text-xs text-[#6d5446]">No active skills match “{query}”.</p>
        ) : (
          <div className="mt-2 flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pr-1">
            {filteredActive.map((item) => {
              const selected = selectedSet.has(item.key);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => toggleKey(item.key)}
                  className={`inline-flex items-center gap-1.5 border-2 px-2.5 py-1 text-xs font-bold transition ${
                    selected
                      ? 'border-[#5b3d2e] bg-[#f2ca7e] text-[#322118] shadow-[2px_2px_0_#7c513b]'
                      : 'border-[#c9b496] bg-[#fffdf7] text-[#543b2e] hover:border-[#8b5e43]'
                  }`}
                >
                  {selected && <Check size={12} />}
                  <span className="gfs-mono text-[11px]">{item.key}</span>
                  <span className="font-semibold opacity-80">— {item.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
