import { useMemo } from 'react';
import { X } from 'lucide-react';

export function CompetencyMultiSelect({
  label,
  hint,
  competencies = [],
  selectedKeys = [],
  onChange,
}) {
  const byKey = useMemo(
    () => new Map(competencies.map((item) => [item.key, item])),
    [competencies],
  );

  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);

  const availableByCategory = useMemo(() => {
    const map = new Map();
    for (const item of competencies) {
      if (item.retiredAt || selectedSet.has(item.key)) continue;
      const cat = item.category || 'General';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat).push(item);
    }
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([cat, list]) => [cat, list.sort((a, b) => a.label.localeCompare(b.label))]);
  }, [competencies, selectedSet]);

  function addKey(key) {
    if (!key || selectedSet.has(key)) return;
    onChange([...selectedKeys, key]);
  }

  function removeKey(key) {
    onChange(selectedKeys.filter((item) => item !== key));
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="gfs-field-label">{label}</span>
        {hint && <span className="text-[11px] text-[#6d5446]">{hint}</span>}
      </div>

      {selectedKeys.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedKeys.map((key) => {
            const def = byKey.get(key);
            const isRetired = Boolean(def?.retiredAt);
            return (
              <span
                key={key}
                title={key}
                className={`inline-flex items-center gap-1.5 border-2 px-2.5 py-1 text-xs font-semibold ${
                  isRetired
                    ? 'border-[#c48d32] bg-[#fdf3d9] text-[#593a0c]'
                    : 'border-[#55704e] bg-[#ebf3e8] text-[#283b24]'
                }`}
              >
                <span>{def?.label ?? key}</span>
                {isRetired && (
                  <span className="bg-[#dfa644] px-1 text-[10px] font-bold text-[#2c1c10]">
                    Retired
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => removeKey(key)}
                  aria-label={`Remove ${def?.label ?? key}`}
                  className="ml-0.5 p-0.5 hover:bg-[#322118]/10"
                >
                  <X size={12} />
                </button>
              </span>
            );
          })}
        </div>
      )}

      <select
        aria-label={`Add ${label ?? 'competency'}`}
        value=""
        onChange={(event) => addKey(event.target.value)}
        disabled={availableByCategory.length === 0}
        className="w-full px-3 py-2 text-sm font-normal disabled:opacity-60"
      >
        <option value="">
          {availableByCategory.length === 0
            ? selectedKeys.length > 0
              ? 'All active competencies selected'
              : 'No active competencies available'
            : '+ Add a skill…'}
        </option>
        {availableByCategory.map(([category, list]) => (
          <optgroup key={category} label={category}>
            {list.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}
