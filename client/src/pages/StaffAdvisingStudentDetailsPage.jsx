import { useStudentWorkflowRevision } from '../features/advising-directory/useStudentWorkflowRevision.js';
import { Navigate, useLocation, useNavigate, useParams } from "react-router-dom";

import {
  getAdvisingStudent,
  toDirectoryView,
} from "../api/advisingStudents.js";

import { useDirectoryResource } from "../features/advising-directory/useDirectoryResource.js";

import { AdvisingStudentSummary } from "../features/advising-directory/AdvisingStudentSummary.jsx";

const loadDetails = (id, signal) =>
  getAdvisingStudent(id, { signal });

export function StaffAdvisingStudentDetailsPage() {
  const workflowRevision = useStudentWorkflowRevision();
  const { studentId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const detail = useDirectoryResource(loadDetails, studentId ?? null, workflowRevision);

  const role = location.pathname.startsWith("/admin/") ? "admin" : "coordinator";

  if (role === "admin") {
    return <Navigate to={`/admin/students?studentId=${encodeURIComponent(studentId)}`} replace />;
  }

  return (
    <AdvisingStudentSummary
      role={role}
      student={
        detail.status === "success"
          ? toDirectoryView(detail.value.data)
          : null
      }
      loading={detail.status === "loading"}
      error={detail.status === "error"}
      onBack={() => navigate(`/${role}/students`)}
    />
  );
}
