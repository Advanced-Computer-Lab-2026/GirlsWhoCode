import { useRef, useState } from 'react';
import { FileSpreadsheet, LoaderCircle, Upload, X } from 'lucide-react';
import { Button } from '../ui/button.jsx';

const EXPECTED_COLUMNS = 'courseCode, name, creditHours, courseType, faculty, major, recommendedSemester, offeringSeason, prerequisites';
export function CourseCsvImport({ onImport, onCancel }) {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [dragged, setDragged] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [rowErrors, setRowErrors] = useState([]);
  const [result, setResult] = useState(null);
  function selectFile(selected) { setFile(selected || null); setError(''); setRowErrors([]); setResult(null); }
  async function submit(event) {
    event.preventDefault(); setError(''); setRowErrors([]); setResult(null);
    if (!file) { setError('Please choose a CSV file.'); return; }
    if (!file.name.toLowerCase().endsWith('.csv')) { setError('Please choose a file with the .csv extension.'); return; }
    setLoading(true);
    try { setResult(await onImport(file)); }
    catch (importError) { setError(importError.message); setRowErrors(importError.rowErrors ?? []); }
    finally { setLoading(false); }
  }
  return <section className="admin-courses-import">
    <form onSubmit={submit} aria-busy={loading}>
      <div className={`admin-courses-upload-zone ${dragged ? 'is-dragging' : ''}`} onDragOver={(e) => { e.preventDefault(); setDragged(true); }} onDragLeave={() => setDragged(false)} onDrop={(e) => { e.preventDefault(); setDragged(false); if (!loading) selectFile(e.dataTransfer.files?.[0]); }}>
        <Upload size={38} aria-hidden="true"/>
        <h2>Drag and drop a CSV file here</h2>
        <p>or <button type="button" disabled={loading} onClick={() => inputRef.current?.click()}>click to browse</button></p>
        <input ref={inputRef} id="course-csv-file" className="sr-only" type="file" accept=".csv,text/csv" disabled={loading} onChange={(e) => selectFile(e.target.files?.[0])}/>
        {file && <div className="admin-courses-file"><FileSpreadsheet size={18}/>{file.name}<button type="button" aria-label="Remove file" onClick={() => { selectFile(null); if (inputRef.current) inputRef.current.value = ''; }} disabled={loading}><X size={15}/></button></div>}
      </div>
      <div className="admin-courses-import-meta"><span>Accepted format: CSV</span><p>Required columns: <code>{EXPECTED_COLUMNS}</code></p><p>Use <code>|</code> to separate seasons or prerequisites. Repeat a course code on separate rows for multiple curriculum placements. Recommended semester may be blank.</p></div>
      {error && <div className="admin-courses-inline-error" role="alert"><strong>{error}</strong>{rowErrors.length > 0 && <ul>{rowErrors.map((item, index) => <li key={`${item.row}-${item.field}-${index}`}>Row {item.row} — {item.field}: {item.message}</li>)}</ul>}</div>}
      {result && <div className="admin-courses-import-result" role="status"><h2>Import completed</h2><p>{result.message}</p><div className="admin-courses-import-counts"><span>Created <strong>{result.created ?? 0}</strong></span><span>Updated <strong>{result.updated ?? 0}</strong></span><span>Total <strong>{result.total ?? 0}</strong></span></div></div>}
      <p className="admin-courses-hint">Import is atomic: if any row is invalid, no courses are imported. Errors will appear after you submit the CSV.</p>
      <div className="admin-courses-form-footer"><div className="admin-courses-form-footer-actions"><Button variant="outline" type="button" onClick={onCancel} disabled={loading}>Back to Courses</Button><Button type="submit" className="admin-courses-orange-button" disabled={loading || !file}>{loading ? <LoaderCircle size={16} className="animate-spin"/> : <Upload size={16}/>} {loading ? 'Importing…' : 'Start Import'}</Button></div></div>
    </form>
  </section>;
}
