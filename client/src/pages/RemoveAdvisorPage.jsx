import { lazy, Suspense } from "react";

import AdvisorPageHeader from "@/components/advising/AdvisorPageHeader.jsx";
import { AdvisorNavigation } from "../components/Advisors/AdvisorNavigation.jsx";
import PageLoadingFallback from "../components/shared/PageLoadingFallback.jsx";

const RemoveAdvisorForm = lazy(() =>
  import("../components/Advisors/RemoveAdvisorForm.jsx").then(
    (module) => ({
      default: module.RemoveAdvisorForm,
    })
  )
);

export function RemoveAdvisorPage() {
  return (
    <div className="advisor-directory-page guc-redesigned-directory advisor-management-page advisor-management-form-page space-y-6">
      <AdvisorPageHeader
        eyebrow="COORDINATOR PORTAL"
        title="Advisor Management"
        description="Manage academic advisors and student assignments."
      />

      <AdvisorNavigation />

      <Suspense fallback={<PageLoadingFallback />}>
        <RemoveAdvisorForm />
      </Suspense>
    </div>
  );
}