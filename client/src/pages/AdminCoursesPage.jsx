import { AdminNavigation } from '../components/Admin/AdminNavigation.jsx';

export function AdminCoursesPage() {
  return (
    <main className="min-h-screen bg-background px-8 py-12 text-foreground">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-3xl font-semibold tracking-tight">
          Admin Management
        </h1>

        <AdminNavigation />

        <section className="mt-8">
          <h2 className="text-2xl font-semibold tracking-tight">
            Course Catalogue
          </h2>

          <p className="mt-2 text-muted-foreground">
            View and manage courses in the catalogue.
          </p>
        </section>
      </div>
    </main>
  );
}