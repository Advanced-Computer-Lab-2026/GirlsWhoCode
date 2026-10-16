
import { useLocation, useNavigate, useParams } from "react-router-dom";

import {
  getAdvisingStudent,
  toDirectoryView,
} from "../api/advisingStudents.js";

import { useDirectoryResource } from "../features/advising-directory/useDirectoryResource.js";

import { AdvisingStudentSummary } from "../features/advising-directory/AdvisingStudentSummary.jsx";

import ScheduleActivityHistoryPage from "./ScheduleActivityHistoryPage.jsx";

const loadDetails = (id, signal) =>
  getAdvisingStudent(id, { signal });

export function StaffAdvisingStudentDetailsPage() {
  const { studentId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const detail = useDirectoryResource(loadDetails, studentId);

  // Req 123 permits coordinators and administrators,
  // not advisors, to view schedule activity history.
  const canViewScheduleHistory =
    location.pathname.startsWith("/coordinator/") ||
    location.pathname.startsWith("/admin/");

  return (
    <div className="space-y-6">
      <AdvisingStudentSummary
        student={
          detail.status === "success"
            ? toDirectoryView(detail.value.data)
            : null
        }
        loading={detail.status === "loading"}
        error={detail.status === "error"}
        onBack={() => navigate(-1)}
      />

      {canViewScheduleHistory && detail.status === "success" && (
        <ScheduleActivityHistoryPage
          key={studentId}
          studentId={studentId}
          embedded
        />
      )}
    </div>
  );
}
