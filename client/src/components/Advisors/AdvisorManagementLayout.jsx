import { Suspense } from "react";
import AdvisorPageHeader from "@/components/advising/AdvisorPageHeader.jsx";
import { AdvisorNavigation } from "./AdvisorNavigation.jsx";
import { AdvisorManagementFormSkeleton } from "./AdvisorManagementStates.jsx";
import "./advisor-management.css";

// Add, Remove and Assign/Reassign share one visual workspace.
export function AdvisorManagementLayout({ children, assignment = false }) {
  return (
    <div className="advisor-directory-page guc-redesigned-directory advisor-management-page advisor-management-v2">
      <AdvisorPageHeader
        eyebrow="COORDINATOR PORTAL"
        title="Advisor Management"
        description="Manage academic advisors and student assignments."
      />
      <div className="advisor-management-split">
        <AdvisorNavigation />
        <div className="advisor-management-content">
          <Suspense fallback={<AdvisorManagementFormSkeleton assignment={assignment} />}>
            {children}
          </Suspense>
        </div>
      </div>
    </div>
  );
}
