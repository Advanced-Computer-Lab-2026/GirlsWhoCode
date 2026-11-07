import { RequestHeader, RequestBadge, RequestLifecycle, RequestLink, RequestEmpty, NewRequestLink } from './ExtraHoursUI.jsx';
import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { listExtraHours, getExtraHoursOptions } from '../../api/extraHours.js';
import { Button } from '../../components/ui/button.jsx';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/table.jsx';
import { useExtraHoursResource } from './useExtraHoursResource.js';
import { cairoDate, money, displayStatus, fieldClass } from './presentation.js';

const statuses = ['not_started', 'awaiting_payment_choice', 'payment_pending', 'paid', 'deferred_to_next_installment', 'failed', 'cancelled', 'refunded'];
function Filter({ label, name, value, options, onChange }) {
  return <label className="eh-filter-field">{label}<select className={fieldClass} name={name} value={value ?? ''} onChange={event => onChange(name, event.target.value)}>
    <option value="">All</option>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
  </select></label>;
}
const options = values => values.map(value => ({ value, label: displayStatus(value) }));

export function ExtraHoursList({ role }) {
  const [search, setSearch] = useSearchParams();
  const query = search.toString();
  const loader = useCallback(signal => listExtraHours(Object.fromEntries(new URLSearchParams(query)), { signal }), [query]);
  const resource = useExtraHoursResource(loader);
  const optionLoader = useCallback(signal => role === 'coordinator' ? getExtraHoursOptions({ signal }) : Promise.resolve({ data: { advisors: [] } }), [role]);
  const filterOptions = useExtraHoursResource(optionLoader);
  const update = (name, value) => setSearch(previous => { const next = new URLSearchParams(previous); if (value) next.set(name, value); else next.delete(name); next.delete('page'); return next; });
  const page = resource.data?.meta.page ?? 1;
  const active = ['studentNumber', 'advisorId', 'decision', 'settlementOption', 'settlementStatus'].some(key => search.has(key));
  return <section className="extra-hours space-y-4">
    <RequestHeader title={role === 'student' ? 'Approved extra-hours requests' : 'Extra-hours requests'} subtitle={role === 'student' ? 'Review your Coordinator-approved requests, including cancelled and refunded history.' : role === 'advisor' ? 'Manage requests for your advising students and track Coordinator decisions.' : 'Review Advisor submissions, verify eligibility and record your decision.'} action={role === 'advisor' ? <NewRequestLink /> : null} />
    {role === 'coordinator' && <div className="eh-filters">
      <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); update('studentNumber', new FormData(event.currentTarget).get('studentNumber').trim()); }}>
        <label className="eh-filter-field min-w-0 flex-1">Student ID<input key={search.get('studentNumber') ?? ''} className={fieldClass} name="studentNumber" defaultValue={search.get('studentNumber') ?? ''} maxLength={80} placeholder="University student number" /></label>
        <Button type="submit">Search</Button><Button type="button" variant="outline" onClick={() => setSearch({})}>Clear Filters</Button>
      </form>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Filter label="Requesting Advisor" name="advisorId" value={search.get('advisorId')} onChange={update} options={filterOptions.data?.data.advisors.map(advisor => ({ value: advisor.id, label: advisor.name })) ?? []} />
        <Filter label="Coordinator decision" name="decision" value={search.get('decision')} onChange={update} options={options(['pending', 'approved', 'rejected'])} />
        <Filter label="Settlement option" name="settlementOption" value={search.get('settlementOption')} onChange={update} options={options(['not_chosen', 'wallet', 'payment_gateway', 'next_university_installment'])} />
        <Filter label="Settlement status" name="settlementStatus" value={search.get('settlementStatus')} onChange={update} options={options(statuses)} />
      </div>
      {filterOptions.error && <p role="alert">Advisor filters could not be loaded. <Button variant="outline" onClick={filterOptions.retry}>Retry filters</Button></p>}
    </div>}
    {resource.loading ? <p role="status">Loading requests…</p> : resource.error ? <div role="alert"><p>{resource.error}</p><Button onClick={resource.retry}>Try again</Button>{query && <Button variant="outline" onClick={() => setSearch({})}>Clear Filters</Button>}</div> : <>
      {!resource.data.data.length ? <RequestEmpty title={active ? 'No requests match these filters' : role === 'student' ? 'No approved requests yet' : 'No requests yet'}>
        <p className="text-sm text-muted-foreground">{active ? 'Try a different student ID or clear the filters to see all requests.' : role === 'student' ? 'Only requests approved by the Coordinator for your student account appear here, including cancelled or refunded history. Pending and rejected requests are not shown.' : role === 'advisor' ? 'Open an assigned student and choose Request extra hours to get started.' : 'Advisor submissions will appear here for review.'}</p>
        {active && <Button variant="outline" onClick={() => setSearch({})}>Clear Filters</Button>}
        {!active && resource.data.meta.total > 0 && <Button variant="outline" onClick={() => setSearch({})}>Return to first page</Button>}
      </RequestEmpty> : <div className="eh-table-wrap eh-request-list"><div className="eh-section-heading"><h2>Requests ({resource.data.meta.total})</h2><span>Submitted times are in Cairo</span></div><Table aria-label="Extra-hours requests"><TableHeader><TableRow>
        {['Student', 'Requesting Advisor', 'Hours / total', 'Decision / request', 'Settlement status', 'Submitted', 'Action'].map(label => <TableHead key={label}>{label}</TableHead>)}
      </TableRow></TableHeader><TableBody>{resource.data.data.map(item => <TableRow key={item.id}>
        <TableCell>{item.studentName ?? 'Student'}<br /><span className="text-muted-foreground">{item.studentNumber ?? 'Unavailable'}</span></TableCell>
        <TableCell>{item.requestingAdvisor.name ?? 'Advisor unavailable'}</TableCell><TableCell>{item.requestedHours} hours<br />{money(item.totalAmountPiasters)}</TableCell>
        <TableCell><RequestLifecycle request={item} /></TableCell><TableCell><RequestBadge value={item.settlementStatus} /><br /><span className="text-muted-foreground">{displayStatus(item.settlementOption)}</span></TableCell>
        <TableCell>{cairoDate(item.submittedAt)}</TableCell><TableCell><RequestLink className="eh-view-details" to={`/${role}/extra-hours/${item.id}`} aria-label={`View request for ${item.studentName ?? item.studentNumber}`}>View details</RequestLink></TableCell>
      </TableRow>)}</TableBody></Table></div>}
      <div className="eh-pagination"><span>{resource.data.meta.total} requests · Page {page} of {Math.max(1, resource.data.meta.totalPages)}</span><nav aria-label="Request pages" className="flex gap-2">
        <Button variant="outline" disabled={page <= 1} onClick={() => setSearch(previous => { const next = new URLSearchParams(previous); next.set('page', String(page - 1)); return next; })}>Previous</Button>
        <Button variant="outline" disabled={page >= resource.data.meta.totalPages} onClick={() => setSearch(previous => { const next = new URLSearchParams(previous); next.set('page', String(page + 1)); return next; })}>Next</Button>
      </nav></div>
    </>}
  </section>;
}
