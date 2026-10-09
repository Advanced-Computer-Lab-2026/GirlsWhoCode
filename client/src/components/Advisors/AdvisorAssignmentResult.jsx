
export function AdvisorAssignmentResult({ result }) {
  if (!result) {
    return null;
  }

  return (
    <div className="mt-6 rounded-lg border border-border p-4">
      <p className="text-sm font-medium text-foreground">
        Advisor assignment updated successfully.
      </p>

      <div className="mt-4">
        <p className="text-sm text-muted-foreground">
          Student
        </p>

        <p className="font-semibold text-foreground">
          {result.student.fullName}
        </p>

        <p className="text-sm text-muted-foreground">
          {result.student.gucEmail}
        </p>
      </div>

      <div className="mt-4">
        <p className="text-sm text-muted-foreground">
          Current Advisor
        </p>

        <p className="font-semibold text-foreground">
          {result.advisor.fullName}
        </p>

        <p className="text-sm text-muted-foreground">
          {result.advisor.gucEmail}
        </p>
      </div>
    </div>
  );
}
