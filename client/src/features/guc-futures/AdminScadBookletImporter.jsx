import { useState } from 'react';
import { CheckSquare, FileUp, LoaderCircle, Sparkles, Square, Upload } from 'lucide-react';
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
  const [importStatus, setImportStatus] = useState('PUBLISHED');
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
      setError('Choose a SCAD PDF booklet first.');
      return;
    }
    if (mode === 'text' && rawText.trim().length < 20) {
      setError('Paste at least one SCAD listing block to analyze.');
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
        setMessage('Document parsed, but no structured SCAD opportunities matched the current filter.');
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
      setMessage(`Imported ${count} SCAD opportunit${count === 1 ? 'y' : 'ies'} as ${importStatus}. Eligible students can see them immediately.`);
      setPreview(null);
      setSelectedIndexes(new Set());
      if (onImported) await onImported();
    } catch (err) {
      setError(err?.response?.data?.error?.message ?? 'Selected SCAD opportunities could not be imported.');
    } finally {
      setImporting(false);
    }
  }

  return (
    <section className="rounded-2xl border border-amber-300 bg-amber-50/70 p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-800">
            <Sparkles size={14} /> SCAD Booklet Analyzer & Importer
          </p>
          <h2 className="mt-1 text-xl font-bold text-stone-900">Import opportunities from SCAD PDF booklets</h2>
          <p className="mt-1 max-w-3xl text-sm text-stone-700">
            Upload an official GUC SCAD Summer Internship Booklet or Startup Career Fair E-Booklet PDF (or paste text) to automatically extract majors/faculties, semesters, duration, work mode, and skills — preview before publishing.
          </p>
        </div>
        <div className="flex gap-1 rounded-xl border border-amber-300 bg-white p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setMode('pdf')}
            className={`rounded-lg px-3 py-1.5 ${mode === 'pdf' ? 'bg-amber-700 text-white' : 'text-stone-700'}`}
          >
            Upload PDF
          </button>
          <button
            type="button"
            onClick={() => setMode('text')}
            className={`rounded-lg px-3 py-1.5 ${mode === 'text' ? 'bg-amber-700 text-white' : 'text-stone-700'}`}
          >
            Paste Text
          </button>
        </div>
      </div>

      {error && <p role="alert" className="mt-3 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">{error}</p>}
      {message && <p className="mt-3 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">{message}</p>}

      <form onSubmit={handleParse} className="mt-4 grid gap-3 md:grid-cols-4">
        {mode === 'pdf' ? (
          <label className="flex cursor-pointer flex-col justify-center rounded-xl border-2 border-dashed border-amber-400 bg-white px-4 py-3 text-sm hover:bg-amber-50/40 md:col-span-2">
            <span className="inline-flex items-center gap-2 font-bold text-stone-900">
              <FileUp size={16} className="text-amber-700" />
              {pdfFileName ? `Selected: ${pdfFileName}` : 'Choose SCAD Booklet PDF (max 10 MB)'}
            </span>
            <span className="mt-0.5 text-xs text-stone-500">Supports multi-hundred-page SCAD Summer & Startup Career Fair booklets</span>
            <input type="file" accept="application/pdf,.pdf" onChange={handleFileChange} className="sr-only" />
          </label>
        ) : (
          <label className="text-xs font-bold text-stone-800 md:col-span-4">
            Paste SCAD booklet text
            <textarea
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste one or more SCAD Summer Booklet tables or Startup Career Fair job blocks..."
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-normal"
            />
          </label>
        )}

        <label className="text-xs font-bold text-stone-800">
          Booklet label
          <input
            value={bookletName}
            onChange={(e) => setBookletName(e.target.value)}
            className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-normal"
          />
        </label>

        <label className="text-xs font-bold text-stone-800">
          Faculty filter (optional)
          <select
            value={facultyFilter}
            onChange={(e) => setFacultyFilter(e.target.value)}
            className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-normal"
          >
            {FACULTIES.map((fac) => (
              <option key={fac || 'ALL'} value={fac}>{fac || 'All faculties & majors'}</option>
            ))}
          </select>
        </label>

        <label className="text-xs font-bold text-stone-800">
          Max preview items
          <select
            value={maxItems}
            onChange={(e) => setMaxItems(Number(e.target.value))}
            className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-normal"
          >
            {[10, 15, 20, 30, 50].map((num) => <option key={num} value={num}>Up to {num} entries</option>)}
          </select>
        </label>

        <label className="text-xs font-bold text-stone-800">
          Refresh past deadlines
          <select
            value={extendDays}
            onChange={(e) => setExtendDays(Number(e.target.value))}
            className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-normal"
          >
            <option value={60}>Roll past dates +60 days (live)</option>
            <option value={90}>Roll past dates +90 days (live)</option>
            <option value={0}>Keep original printed dates</option>
          </select>
        </label>

        <div className="flex items-end md:col-span-2">
          <button
            type="submit"
            disabled={parsing}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-700 px-4 py-2 text-sm font-bold text-white hover:bg-amber-800 disabled:opacity-60"
          >
            {parsing ? <LoaderCircle size={16} className="animate-spin" /> : <Upload size={16} />}
            {parsing ? 'Analyzing PDF...' : 'Analyze SCAD Booklet'}
          </button>
        </div>
      </form>

      {preview && (
        <div className="mt-5 rounded-xl border border-amber-300 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3">
            <div>
              <p className="font-mono text-xs font-bold uppercase text-amber-800">
                Detected: {preview.format.replaceAll('_', ' ')} · {preview.pageCount} pages scanned
              </p>
              <p className="mt-0.5 text-sm font-bold text-stone-900">
                Found {preview.totalParsed} listings ({preview.matchedAfterFilter} matched filter; previewing {preview.returnedCount})
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleAll}
                className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-50"
              >
                {selectedIndexes.size === preview.items.length ? 'Deselect all' : 'Select all'}
              </button>
              <select
                value={selectedPathwayId}
                onChange={(e) => setSelectedPathwayId(e.target.value)}
                className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-semibold"
                aria-label="Link imported opportunities to pathway"
              >
                <option value="">Auto-link (GUC Career Launch)</option>
                {pathways.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
              <select
                value={importStatus}
                onChange={(e) => setImportStatus(e.target.value)}
                className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-semibold"
                aria-label="Import status"
              >
                <option value="PUBLISHED">Publish immediately</option>
                <option value="DRAFT">Save as Draft</option>
              </select>
              <button
                type="button"
                disabled={importing || selectedIndexes.size === 0}
                onClick={handleImport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#506047] px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50"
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
                  className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left text-xs transition ${checked ? 'border-emerald-500 bg-emerald-50/40' : 'border-stone-200 bg-stone-50/50 opacity-70'}`}
                >
                  <span className="mt-0.5 text-emerald-700">{checked ? <CheckSquare size={16} /> : <Square size={16} />}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-stone-900">{item.title}</p>
                      <span className="font-mono text-[11px] font-semibold text-amber-900">
                        {majorsLabel} · {semLabel}
                        {item.durationWeeks ? ` · ${item.durationWeeks}w` : ''}
                        {item.estimatedWeeklyHours ? ` · ${item.estimatedWeeklyHours}h/wk` : ''}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-stone-600">{item.summary}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px] font-bold">
                      <span className="rounded bg-stone-100 px-1.5 py-0.5 text-stone-700">{item.city || item.country}</span>
                      {item.workMode && <span className="rounded bg-stone-100 px-1.5 py-0.5 text-stone-700">{item.workMode}</span>}
                      {item.fundingType !== 'UNSPECIFIED' && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-900">{item.fundingType}</span>}
                      {(item.eligibilityRules?.requiredCompetencyKeys ?? []).map((key) => (
                        <span key={key} className="rounded bg-indigo-100 px-1.5 py-0.5 text-indigo-800">{key}</span>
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
