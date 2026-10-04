export function RemoveAdvisorResult({ advisor }) {
  if (!advisor) {
    return null;
  }

  return (
    <div className="mt-6 rounded-lg border border-border p-4">
      <p className="text-sm text-muted-foreground">
        Advisor removed successfully
      </p>

      <p className="mt-1 text-lg font-semibold text-foreground">
        {advisor.fullName}
      </p>

      <p className="mt-1 text-sm text-muted-foreground">
        {advisor.gucEmail}
      </p>
    </div>
  );
}