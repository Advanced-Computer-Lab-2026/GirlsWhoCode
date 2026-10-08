export function AdvisorLookupResult({ advisor }) {
  if (!advisor) {
    return null;
  }

  return (
    <div className="mt-6 rounded-lg border border-border p-4">
      <p className="text-sm text-muted-foreground">
        Advisor full name
      </p>

      <p className="mt-1 text-lg font-semibold text-foreground">
        {advisor.fullName}
      </p>
    </div>
  );
}