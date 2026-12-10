export default function AcademicDetailCard({ kind, rows, total }) {
    const empty = { history: 'No academic attempts recorded.', remaining: 'No remaining required courses in these records.', graduation: 'No course assignments in the selected plan.', alternatives: 'No verified available alternatives.', offerings: 'No offerings on this page.' };
    return <>
        {!rows.length ? <p className="mochi-card-empty">{empty[kind]}</p> : <ul className="mochi-card-list">
            {rows.map((row, index) => <li key={index}><strong>{row.label}</strong><p>{row.detail}</p></li>)}
        </ul>}
        {total > rows.length && <p className="mochi-card-muted">Showing {rows.length} of {total}. {kind === 'offerings' ? 'Ask for another page to view more.' : 'Ask for a smaller term or course selection to view more.'}</p>}
    </>;
}
