import { lazy } from "react";
import { AdvisorManagementLayout } from "../components/Advisors/AdvisorManagementLayout.jsx";

const RemoveAdvisorForm = lazy(() =>
  import("../components/Advisors/RemoveAdvisorForm.jsx").then((module) => ({
    default: module.RemoveAdvisorForm,
  }))
);

export function RemoveAdvisorPage() {
  return (
    <AdvisorManagementLayout>
      <RemoveAdvisorForm />
    </AdvisorManagementLayout>
  );
}
