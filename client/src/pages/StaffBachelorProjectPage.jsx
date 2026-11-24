import { Link, useLocation, useParams } from "react-router-dom";
import { BachelorProjectAssignmentForm } from "../features/bachelor-project/BachelorProjectAssignmentForm.jsx";

export function StaffBachelorProjectPage() {
  const { studentId } = useParams();
  const { pathname } = useLocation();

  const rolePrefix = pathname.startsWith("/coordinator/")
    ? "/coordinator"
    : "/advisor";

  if (!studentId) {
    return (
      <main className="mx-auto max-w-3xl p-6">
        <h1 className="text-2xl font-semibold">Bachelor Project</h1>
        <p className="mt-3">Please select an advising student first.</p>

        <Link
          to={`${rolePrefix}/bachelor-project`}
          className="mt-4 inline-block rounded-md bg-black px-4 py-2 text-white"
        >
          Select Student
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl p-6">
      <BachelorProjectAssignmentForm studentId={studentId} useSharedTermSelector={rolePrefix === "/coordinator"} />
    </main>
  );
}