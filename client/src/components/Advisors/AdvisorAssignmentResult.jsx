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

      <div className="mt-6 border-t border-border pt-4">
        <h3 className="font-semibold text-foreground">
          Advisor History
        </h3>

        <div className="mt-4 space-y-4">
          {result.advisorHistory.map((entry, index) => (
            <div
              key={`${entry.advisor.gucEmail}-${entry.assignedAt}`}
              className="rounded-md border border-border p-3"
            >
              <p className="font-medium text-foreground">
                {entry.advisor.fullName}
              </p>

              <p className="text-sm text-muted-foreground">
                {entry.advisor.gucEmail}
              </p>

              <p className="mt-2 text-sm text-muted-foreground">
                Assigned:{' '}
                {new Date(entry.assignedAt).toLocaleString()}
              </p>

              <p className="text-sm text-muted-foreground">
                {entry.unassignedAt
                  ? `Unassigned: ${new Date(
                      entry.unassignedAt,
                    ).toLocaleString()}`
                  : 'Current advisor'}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}