/** Shared term selector; parent owns active-term policy and fetch/retry state. */
export function AcademicTermSelector({ id = 'schedule-term', terms = [], value, onChange, disabled = false }) {
  return <>
    <label className="sr-only" htmlFor={id}>Academic term</label>
    <select id={id} value={value} onChange={event => onChange(event.target.value)} disabled={disabled}
      className="h-11 min-w-[210px] max-w-full rounded-xl border border-[#d3e0eb] bg-white px-3 text-sm font-semibold text-[#2a4765] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ee8330]">
      <option value="" disabled>Select academic term</option>
      {terms.map(item => <option key={item._id} value={item._id}>{item.academicYear} · {item.season}</option>)}
    </select>
  </>;
}
