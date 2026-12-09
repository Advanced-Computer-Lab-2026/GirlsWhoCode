import { useState } from 'react';
import { CheckSquare, FileText, FileUp, LoaderCircle, Square, Upload } from 'lucide-react';
import api from '../../lib/api.js';

const FACULTIES = ['', 'MET', 'IET', 'BI', 'MGT', 'EMS', 'AA', 'PH & BIO', 'LAW', 'ARCH', 'CIVIL'];

export function AdminScadBookletImporter({ pathways = [], onImported }) {
  const [mode, setMode] = useState('pdf');
  const [bookletName, setBookletName] = useState('SCAD Summer Internship Booklet 2026');
  const [pdfBase64, setPdfBase64] = useState('');
  const [pdfFileName, setPdfFileName] = useState('');
  const [rawText, setRawText] = useState('');
  const [facultyFilter, setFacultyFilter] = useState('');
  const [maxItems, setMaxItems] = useState(20);
  const [extendDays, setExtendDays] = useState(60);
  const [importStatus, setImportStatus] = useState('DRAFT');
  const [selectedPathwayId, setSelectedPathwayId] = useState('');

  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [preview, setPreview] = useState(null);
  const [selectedIndexes, setSelectedIndexes] = useState(new Set());
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  function handleFileChange(event) {
    const file = event.target.files?.[0];
    setError('');
    setMessage('');
    if (!file) {
      setPdfBase64('');
      setPdfFileName('');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('PDF exceeds the 10 MB upload limit.');
      return;
    }
    setPdfFileName(file.name);
    setBookletName(file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '));
    const reader = new FileReader();
    reader.onload = () => {
      setPdfBase64(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => setError('Could not read the selected PDF file.');
    reader.readAsDataURL(file);
  }

  async function handleParse(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (mode === 'pdf' && !pdfBase64) {
      setError('Select an official SCAD PDF booklet before analyzing.');
      return;
    }
    if (mode === 'text' && rawText.trim().length < 20) {
      setError('Paste at least one structured SCAD listing block to analyze.');
      return;
    }

    setParsing(true);
    try {
      const payload = {
        bookletName: bookletName.trim() || 'SCAD Booklet',
        facultyFilter: facultyFilter || null,
        maxItems: Number(maxItems) || 20,
        extendPastDeadlinesDays: Number(extendDays) || 0,
        ...(mode === 'pdf' ? { pdfBase64 } : { rawText }),
      };
      const response = await api.post('/guc-futures/admin/scad-booklet/parse', payload);
      const data = response.data?.data ?? null;
      setPreview(data);
      setSelectedIndexes(new Set((data?.items ?? []).map((_, index) => index)));
      if (!data?.items?.length) {
        setMessage('Document parsed, but no structured SCAD opportunities matched the selected filter.');
      }
    } catch (err) {
      setError(err?.response?.data?.error?.message ?? 'Could not analyze the SCAD booklet. Confirm it is a valid PDF or structured text.');
    } finally {
      setParsing(false);
    }
  }

  function toggleRow(index) {
    setSelectedIndexes((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  function toggleAll() {
    const count = preview?.items?.length ?? 0;
    if (selectedIndexes.size === count) setSelectedIndexes(new Set());
    else setSelectedIndexes(new Set(Array.from({ length: count }, (_, idx) => idx)));
  }

  async function handleImport() {
    if (!preview?.items?.length || selectedIndexes.size === 0) return;
    setImporting(true);
    setError('');
    setMessage('');
    try {
      const itemsToImport = preview.items
        .filter((_, idx) => selectedIndexes.has(idx))
        .map((item) => {
          const cleanItem = { ...item };
          delete cleanItem.rawMetadata;
          return cleanItem;
        });

      const response = await api.post('/guc-futures/admin/scad-booklet/import', {
        status: importStatus,
        pathwayIds: selectedPathwayId ? [selectedPathwayId] : [],
        items: itemsToImport,
      });
      const count = response.data?.data?.importedCount ?? itemsToImport.length;
      setMessage(
        importStatus === 'DRAFT'
          ? `Imported ${count} SCAD opportunit${count === 1 ? 'y' : 'ies'} as Draft (queued on the Verification Desk).`
          : `Imported and published ${count} verified SCAD opportunit${count === 1 ? 'y' : 'ies'}.`,
      );
      setPreview(null);
      setSelectedIndexes(new Set());
      if (onImported) await onImported();
    } catch (err) {
      setError(err?.response?.data?.error?.message ?? 'Selected SCAD opportunities could not be imported.');
    } finally {
      setImporting(false);
    }
  }

  const activePathways = pathways.filter((p) => p.status !== 'RETIRED');

  return (
    <section className="gfs-panel-warm p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#d8c7ae] pb-4">
        <div>
          <p className="gfs-eyebrow flex items-center gap-1.5">
            <FileText size={13} /> Official SCAD Booklet Importer
          </p>
          <h3 className="mt-1 text-lg font-bold text-[#2c201b]">
            Batch-extract opportunities from GUC SCAD booklets
          </h3>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[#5a4336]">
            Upload an official GUC SCAD Summer Internship Booklet or Startup Career Fair PDF (or structured text) to extract majors, semester rules, duration, work mode, and competencies for review before publication.
          </p>
        </div>
        <div className="flex gap-1 rounded-lg border border-[#d8c7ae] bg-[#f5ebd9] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode('pdf')}
            className={`rounded-md px-3 py-1.5 transition ${mode === 'pdf' ? 'bg-[#6d4432] text-[#fffdf7]' : 'text-[#5a4336] hover:text-[#2c201b]'}`}
          >
            Upload PDF
          </button>
          <button
            type="button"
            onClick={() => setMode('text')}
            className={`rounded-md px-3 py-1.5 transition ${mode === 'text' ? 'bg-[#6d4432] text-[#fffdf7]' : 'text-[#5a4336] hover:text-[#2c201b]'}`}
          >
            Paste Text
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-3 rounded-lg border border-[#d59a97] bg-[#fae9e7] px-3.5 py-2 text-xs font-semibold text-[#8f3532]">
          {error}
        </p>
      )}
      {message && (
        <p className="mt-3 rounded-lg border border-[#9cb394] bg-[#ebf3e8] px-3.5 py-2 text-xs font-semibold text-[#2d4527]">
          {message}
        </p>
      )}

      <form onSubmit={handleParse} className="mt-4 grid gap-3.5 md:grid-cols-4">
        {mode === 'pdf' ? (
          <label className="flex cursor-pointer flex-col justify-center rounded-lg border border-dashed border-[#b89c79] bg-[#fffdf7] px-4 py-3 text-sm transition hover:border-[#6d4432] md:col-span-2">
            <span className="inline-flex items-center gap-2 font-semibold text-[#2c201b]">
              <FileUp size={16} className="text-[#6d4432]" />
              {pdfFileName ? `Selected: ${pdfFileName}` : 'Choose SCAD Booklet PDF (max 10 MB)'}
            </span>
            <span className="mt-0.5 text-xs text-[#786050]">
              Supports multi-page SCAD Summer Internship &amp; Career Fair booklets
            </span>
            <input type="file" accept="application/pdf,.pdf" onChange={handleFileChange} className="sr-only" />
          </label>
        ) : (
          <label className="gfs-field-label md:col-span-4">
            Paste SCAD booklet text
            <textarea
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste one or more official SCAD booklet blocks..."
              className="mt-1.5 w-full px-3 py-2 text-sm font-normal"
            />
          </label>
        )}

        <label className="gfs-field-label">
          Booklet label
          <input
            type="text"
            value={bookletName}
            onChange={(e) => setBookletName(e.target.value)}
            className="mt-1.5 w-full px-3 py-2 text-sm font-normal"
          />
        </label>

        <label className="gfs-field-label">
          Faculty filter (optional)
          <select
            value={facultyFilter}
            onChange={(e) => setFacultyFilter(e.target.value)}
            className="mt-1.5 w-full px-3 py-2 text-sm font-normal"
          >
            {FACULTIES.map((fac) => (
              <option key={fac || 'ALL'} value={fac}>{fac || 'All faculties & majors'}</option>
            ))}
          </select>
        </label>

        <label className="gfs-field-label">
          Max preview entries
          <select
            value={maxItems}
            onChange={(e) => setMaxItems(Number(e.target.value))}
            className="mt-1.5 w-full px-3 py-2 text-sm font-normal"
          >
            {[10, 15, 20, 30, 50].map((num) => <option key={num} value={num}>Up to {num} entries</option>)}
          </select>
        </label>

        <label className="gfs-field-label">
          Past-date handling
          <select
            value={extendDays}
            onChange={(e) => setExtendDays(Number(e.target.value))}
            className="mt-1.5 w-full px-3 py-2 text-sm font-normal"
          >
            <option value={0}>Preserve original printed dates</option>
            <option value={60}>Roll past dates +60 days</option>
            <option value={90}>Roll past dates +90 days</option>
          </select>
        </label>

        <div className="flex items-end md:col-span-2">
          <button
            type="submit"
            disabled={parsing}
            className="gfs-btn-wood inline-flex items-center gap-2 px-4 py-2 text-xs disabled:opacity-60"
          >
            {parsing ? <LoaderCircle size={15} className="animate-spin" /> : <Upload size={15} />}
            {parsing ? 'Analyzing booklet…' : 'Analyze SCAD Booklet'}
          </button>
        </div>
      </form>

      {preview && (
        <div className="mt-5 rounded-lg border border-[#d8c7ae] bg-[#fffdf7] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eadbc2] pb-3">
            <div>
              <p className="gfs-mono text-[11px] font-semibold uppercase tracking-wider text-[#6d4432]">
                Format: {preview.format.replaceAll('_', ' ')} · {preview.pageCount} page{preview.pageCount === 1 ? '' : 's'} scanned
              </p>
              <p className="mt-0.5 text-sm font-bold text-[#2c201b]">
                {preview.totalParsed} listings extracted ({preview.matchedAfterFilter} matched filter; previewing {preview.returnedCount})
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleAll}
                className="gfs-btn-secondary px-2.5 py-1.5 text-xs"
              >
                {selectedIndexes.size === preview.items.length ? 'Deselect all' : 'Select all'}
              </button>
              <select
                value={selectedPathwayId}
                onChange={(e) => setSelectedPathwayId(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-medium"
                aria-label="Link imported opportunities to pathway"
              >
                <option value="">Auto-link (GUC Career Launch)</option>
                {activePathways.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
              <select
                value={importStatus}
                onChange={(e) => setImportStatus(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-medium"
                aria-label="Import status"
              >
                <option value="DRAFT">Import as Draft (awaiting verification)</option>
                <option value="PUBLISHED">Import &amp; Publish as Verified</option>
              </select>
              <button
                type="button"
                disabled={importing || selectedIndexes.size === 0}
                onClick={handleImport}
                className="gfs-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs disabled:opacity-50"
              >
                {importing ? <LoaderCircle size={14} className="animate-spin" /> : null}
                Import selected ({selectedIndexes.size})
              </button>
            </div>
          </div>

          <div className="mt-3 max-h-80 space-y-2 overflow-y-auto pr-1">
            {preview.items.map((item, idx) => {
              const checked = selectedIndexes.has(idx);
              const majorsLabel = item.eligibilityRules?.eligibleMajors?.length
                ? item.eligibilityRules.eligibleMajors.join(', ')
                : 'All Majors';
              const semLabel = item.eligibilityRules?.minimumSemester
                ? `Sem ${item.eligibilityRules.minimumSemester}${item.eligibilityRules.maximumSemester ? `–${item.eligibilityRules.maximumSemester}` : '+'}`
                : 'Any semester';
              return (
                <button
                  type="button"
                  key={`${item.title}-${idx}`}
                  onClick={() => toggleRow(idx)}
                  className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left text-xs transition ${
                    checked
                      ? 'border-[#9cb394] bg-[#ebf3e8]/60'
                      : 'border-[#d8c7ae] bg-[#fff8ea]/60 opacity-70'
                  }`}
                >
                  <span className="mt-0.5 text-[#506047]">{checked ? <CheckSquare size={16} /> : <Square size={16} />}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-[#2c201b]">{item.title}</p>
                      <span className="gfs-mono text-[11px] font-semibold text-[#6d4432]">
                        {majorsLabel} · {semLabel}
                        {item.durationWeeks ? ` · ${item.durationWeeks}w` : ''}
                        {item.estimatedWeeklyHours ? ` · ${item.estimatedWeeklyHours}h/wk` : ''}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[#5a4336]">{item.summary}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px] font-semibold">
                      <span className="rounded bg-[#f5ebd9] px-2 py-0.5 text-[#5b3d2e]">{item.city || item.country}</span>
                      {item.workMode && <span className="rounded bg-[#f5ebd9] px-2 py-0.5 text-[#5b3d2e]">{item.workMode.replaceAll('_', ' ')}</span>}
                      {item.fundingType !== 'UNSPECIFIED' && (
                        <span className="rounded bg-[#fdf3d9] px-2 py-0.5 text-[#8a5a14]">{item.fundingType.replaceAll('_', ' ')}</span>
                      )}
                      {(item.eligibilityRules?.requiredCompetencyKeys ?? []).map((key) => (
                        <span key={key} className="gfs-mono rounded bg-[#e7f1ef] px-2 py-0.5 text-[#355b56]">{key}</span>
                      ))}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
