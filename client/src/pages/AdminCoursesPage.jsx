import { ArrowLeft, Plus, Upload } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import AdvisorPageHeader from '../components/advising/AdvisorPageHeader.jsx';
import { CourseForm } from '../components/Courses/CourseForm.jsx';
import { CourseTable } from '../components/Courses/CourseTable.jsx';
import { CourseSummary } from '../components/Courses/CourseSummary.jsx';
import { DeleteCourseDialog } from '../components/Courses/DeleteCourseDialog.jsx';
import { CourseCsvImport } from '../components/Courses/CourseCsvImport.jsx';
import { Button } from '../components/ui/button.jsx';
import { createCourse, deleteCourse, getCourse, getCourses, importCoursesCsv, updateCourse } from '../services/courseService.js';
import '../components/Courses/adminCourses.css';

const PAGE_SIZE = 7;

function courseToFormValues(course) {
  return {
    courseCode: course.courseCode ?? '',
    name: course.name ?? '',
    creditHours: String(course.creditHours ?? ''),
    courseType: course.courseType ?? 'CORE',
    curriculumPlacements: course.curriculumPlacements?.length ? course.curriculumPlacements.map((p) => ({
      faculty: p.faculty ?? '', major: p.major ?? '', recommendedSemester: String(p.recommendedSemester ?? ''),
    })) : [{ faculty: '', major: '', recommendedSemester: '' }],
    offeringSeasons: course.offeringSeasons ?? [],
    prerequisites: course.prerequisites?.map((p) => typeof p === 'string' ? p : p.courseCode).filter(Boolean).join(', ') ?? '',
  };
}

export function AdminCoursesPage() {
  const [mode, setMode] = useState('list');
  const [feedback, setFeedback] = useState('');
  const [courses, setCourses] = useState([]);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadCourses = useCallback(async () => {
    const result = await getCourses(page, PAGE_SIZE);
    return { rows: result.data ?? [], meta: result.meta ?? {} };
  }, [page]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(async () => {
      if (cancelled) return;
      setLoading(true);
      setError('');
      try {
        const result = await loadCourses();
        if (cancelled) return;
        setCourses(result.rows);
        setMeta({ total: result.meta.total ?? result.rows.length, totalPages: Math.max(1, result.meta.totalPages || 1) });
        setSelectedId((previous) => result.rows.some((row) => row._id === previous) ? previous : result.rows[0]?._id ?? null);
      } catch (requestError) {
        if (!cancelled) { setError(requestError.message); setCourses([]); setSelectedId(null); }
      } finally { if (!cancelled) setLoading(false); }
    });
    return () => { cancelled = true; };
  }, [loadCourses, refreshKey]);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    Promise.resolve().then(async () => {
      if (cancelled) return;
      setDetailsLoading(true);
      try {
        const detail = await getCourse(selectedId);
        if (!cancelled) setSelectedCourse(detail);
      } catch (requestError) {
        if (!cancelled) { setSelectedCourse(null); setError(requestError.message); }
      } finally { if (!cancelled) setDetailsLoading(false); }
    });
    return () => { cancelled = true; };
  }, [selectedId, refreshKey]);

  function goTo(modeName) { setFeedback(''); setError(''); setMode(modeName); window.scrollTo?.(0, 0); }
  function chooseCourse(course) { setSelectedId(course._id); setSelectedCourse((current) => current?._id === course._id ? current : null); }
  function changePage(next) { setSelectedCourse(null); setSelectedId(null); setPage(next); }

  async function handleCreate(data) {
    const created = await createCourse(data);
    setFeedback('Course created successfully.');
    setSelectedId(created._id);
    setSelectedCourse(created);
    setMode('list');
    if (page !== 1) setPage(1);
    else setRefreshKey((n) => n + 1);
    return created;
  }
  async function handleUpdate(data) {
    if (!selectedCourse) throw new Error('No course selected.');
    const updated = await updateCourse(selectedCourse._id, data);
    setSelectedCourse(updated);
    setSelectedId(updated._id);
    setFeedback('Course updated successfully.');
    setMode('list');
    setRefreshKey((n) => n + 1);
    return updated;
  }
  async function handleDeleteConfirm() {
    if (!selectedCourse) return;
    setDeleting(true);
    setError('');
    try {
      await deleteCourse(selectedCourse._id);
      setDeleteOpen(false);
      setSelectedCourse(null);
      setSelectedId(null);
      setFeedback('Course deleted successfully.');
      setMode('list');
      if (courses.length === 1 && page > 1) setPage((p) => p - 1);
      else setRefreshKey((n) => n + 1);
    } catch (deleteError) { setError(deleteError.message); }
    finally { setDeleting(false); }
  }
  async function handleCsvImport(file) {
    const result = await importCoursesCsv(file);
    if (page !== 1) setPage(1);
    else setRefreshKey((n) => n + 1);
    return result;
  }

  const overview = mode === 'list';
  const titles = { create: 'Create Course', edit: 'Edit Course', import: 'Import Course Catalogue' };
  return (
    <main className="advisor-directory-page guc-redesigned-directory guc-attention-page admin-courses-page">
      {overview ? (
        <>
          <AdvisorPageHeader eyebrow="ADMINISTRATOR PORTAL" title="Courses" description="Create, update, and review course catalogue information."
            action={<div className="admin-courses-header-actions"><Button variant="outline" onClick={() => goTo('import')}><Upload className="size-4"/> Import CSV</Button><Button className="admin-courses-orange-button" onClick={() => goTo('create')}><Plus className="size-4"/> Add Course</Button></div>} />
          {feedback && <p role="status" className="admin-courses-feedback">{feedback}</p>}
          <div className="admin-courses-overview">
            <CourseSummary course={selectedCourse?._id === selectedId ? selectedCourse : null} loading={loading || detailsLoading} onEdit={() => goTo('edit')} />
            <CourseTable courses={courses} loading={loading} error={error} selectedId={selectedId} page={page} pageSize={PAGE_SIZE} totalPages={meta.totalPages} total={meta.total} onSelectCourse={chooseCourse} onPageChange={changePage} onRetry={() => setRefreshKey((n) => n + 1)}/>
          </div>
        </>
      ) : (
        <div className="admin-courses-editor">
          <button className="admin-courses-breadcrumb" type="button" onClick={() => goTo('list')}><ArrowLeft size={16}/> Courses <span>/ {mode === 'create' ? 'Create' : mode === 'edit' ? 'Edit' : 'Import CSV'}</span></button>
          <div className="admin-courses-editor-heading">
            <h1>{titles[mode]}</h1>
            <p>{mode === 'create' ? 'Add a new course with its academic details, prerequisites, and curriculum placements.' : mode === 'edit' ? 'Update the selected course information, prerequisites, and curriculum placements.' : 'Upload a CSV file to create or update courses in bulk.'}</p>
            {mode === 'edit' && selectedCourse && <span className="admin-courses-course-chip">{selectedCourse.courseCode} · {selectedCourse.name}</span>}
          </div>
          {mode === 'create' && <CourseForm key="create" onSubmit={handleCreate} submitLabel="Create Course" onCancel={() => goTo('list')}/>} 
          {mode === 'edit' && selectedCourse && <CourseForm key={selectedCourse._id} initialValues={courseToFormValues(selectedCourse)} onSubmit={handleUpdate} submitLabel="Save Changes" onCancel={() => goTo('list')} onDelete={() => setDeleteOpen(true)}/>}
          {mode === 'import' && <CourseCsvImport onImport={handleCsvImport} onCancel={() => goTo('list')}/>}
          {error && <p role="alert" className="admin-courses-inline-error">{error}</p>}
        </div>
      )}
      <DeleteCourseDialog course={selectedCourse} open={deleteOpen} onOpenChange={setDeleteOpen} onConfirm={handleDeleteConfirm} error={error} deleting={deleting}/>
    </main>
  );
}
