import { Link, useLocation, useParams } from "react-router-dom";
import { BachelorProjectAssignmentForm } from "../features/bachelor-project/BachelorProjectAssignmentForm.jsx";
import AdvisorPageHeader from "../components/advising/AdvisorPageHeader.jsx";
import { Button } from "../components/ui/button.jsx";
import { ArrowLeft } from "lucide-react";

export function StaffBachelorProjectPage() {
  const { studentId } = useParams();
  const { pathname } = useLocation();

  const rolePrefix = pathname.startsWith("/coordinator")
    ? "/coordinator"
    : "/advisor";

  const isCoordinator = rolePrefix === "/coordinator";

  if (!studentId) {
    return (
      <section className="space-y-6" aria-label="Bachelor Project">
        <AdvisorPageHeader
          eyebrow={isCoordinator ? "COORDINATOR PORTAL" : "ADVISOR PORTAL"}
          title="Bachelor Project"
          description="Please select an advising student first."
          action={
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link to={`${rolePrefix}/bachelor-project`} />}
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Select Student
            </Button>
          }
        />
        <div className="rounded-xl border border-[#EADACD] bg-white p-6 shadow-sm max-w-xl text-[#52494B]">
          <p className="text-sm">Please select an advising student to proceed with the bachelor project assignment.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-6" aria-label="Bachelor Project">
      <AdvisorPageHeader
        eyebrow={isCoordinator ? "COORDINATOR PORTAL" : "ADVISOR PORTAL"}
        title="Bachelor Project Assignment"
        description="Assign bachelor project term for the advising student."
        action={
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link to={`${rolePrefix}/bachelor-project`} />}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to selection
          </Button>
        }
      />
      <div className="overflow-hidden rounded-xl border border-[#EADACD] bg-white p-6 shadow-sm max-w-3xl">
        <BachelorProjectAssignmentForm studentId={studentId} useSharedTermSelector={isCoordinator} />
      </div>
    </section>
  );
}