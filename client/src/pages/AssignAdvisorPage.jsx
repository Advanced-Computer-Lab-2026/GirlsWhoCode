import { lazy } from "react";
import { AdvisorManagementLayout } from "../components/Advisors/AdvisorManagementLayout.jsx";

const AdvisorAssignmentForm = lazy(() =>
  import("../components/Advisors/AdvisorAssignmentForm.jsx").then((module) => ({
    default: module.AdvisorAssignmentForm,
  }))
);

export function AssignAdvisorPage() {
  return (
    <AdvisorManagementLayout assignment>
      <AdvisorAssignmentForm />
    </AdvisorManagementLayout>
  );
}
