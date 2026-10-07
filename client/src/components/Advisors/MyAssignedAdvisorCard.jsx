import { Mail, UserRound } from 'lucide-react';

export function MyAssignedAdvisorCard({ advisor }) {
  if (!advisor) {
    return (
      <section className="rounded-lg border bg-background p-6">
        <h2 className="text-lg font-semibold">
          My Assigned Advisor
        </h2>

        <p className="mt-3 text-sm text-muted-foreground">
          You do not currently have an assigned advisor.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-lg border bg-background p-6">
      <h2 className="text-lg font-semibold">
        My Assigned Advisor
      </h2>

      <div className="mt-6 space-y-5">
        <div className="flex items-start gap-3">
          <UserRound
            className="mt-1 h-5 w-5 text-muted-foreground"
            aria-hidden="true"
          />

          <div>
            <p className="text-sm text-muted-foreground">
              Name
            </p>

            <p className="font-medium">
              {advisor.fullName}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <Mail
            className="mt-1 h-5 w-5 text-muted-foreground"
            aria-hidden="true"
          />

          <div>
            <p className="text-sm text-muted-foreground">
              GUC Email
            </p>

            <p className="font-medium">
              {advisor.gucEmail}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}