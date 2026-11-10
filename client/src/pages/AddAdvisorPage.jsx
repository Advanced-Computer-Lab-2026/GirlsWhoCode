import { lazy } from "react";
import { AdvisorManagementLayout } from "../components/Advisors/AdvisorManagementLayout.jsx";

const AdvisorLookupForm = lazy(() =>
  import("../components/Advisors/AdvisorLookupForm.jsx").then((module) => ({
    default: module.AdvisorLookupForm,
  }))
);

export function AddAdvisorPage() {
  return (
    <AdvisorManagementLayout>
      <AdvisorLookupForm />
    </AdvisorManagementLayout>
  );
}
