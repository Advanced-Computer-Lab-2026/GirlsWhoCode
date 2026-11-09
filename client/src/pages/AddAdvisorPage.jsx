import { lazy, Suspense } from "react";

import AdvisorPageHeader from "@/components/advising/AdvisorPageHeader.jsx";
import { AdvisorNavigation } from "../components/Advisors/AdvisorNavigation.jsx";
import PageLoadingFallback from "../components/shared/PageLoadingFallback.jsx";

const AdvisorLookupForm = lazy(() =>
  import("../components/Advisors/AdvisorLookupForm.jsx").then(
    (module) => ({
      default: module.AdvisorLookupForm,
    })
  )
);

export function AddAdvisorPage() {
  return (
    <div className="advisor-directory-page guc-redesigned-directory advisor-management-page space-y-6">
      <AdvisorPageHeader
        eyebrow="COORDINATOR PORTAL"
        title="Advisor Management"
        description="Manage academic advisors and student assignments."
      />

      <AdvisorNavigation />

      <Suspense fallback={<PageLoadingFallback />}>
        <AdvisorLookupForm />
      </Suspense>
    </div>
  );
}