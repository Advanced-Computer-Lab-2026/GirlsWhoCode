export default function StudentProfileSkeleton({ overview = true, actionCount = 3, showTerm = true }) {
    return <section className="student-workspace-header coordinator-profile-identity-card coordinator-profile-new-skeleton" role="status" aria-busy="true">
            <span className="sr-only">Loading student details...</span>
            <div className="student-workspace-identity" aria-hidden="true">
                <span className="acl-skeleton-line coordinator-profile-skeleton-crumb" />
                <div className="student-workspace-person">
                    <span className="student-workspace-avatar acl-skeleton-line" />
                    <div className="coordinator-profile-skeleton-person">
                        <span className="acl-skeleton-line coordinator-profile-skeleton-name" />
                        <span className="acl-skeleton-line coordinator-profile-skeleton-email" />
                    </div>
                    <div className="student-workspace-status">
                        <span className="acl-skeleton-line coordinator-profile-skeleton-status" />
                        <span className="acl-skeleton-line coordinator-profile-skeleton-type" />
                    </div>
                </div>
            </div>
            {overview && <div className="coordinator-profile-landing-body" aria-hidden="true">
                <div className="coordinator-profile-field-grid coordinator-profile-independent-columns">
                    {[4, 4, 3].map((count, column) => <div key={column} className="coordinator-profile-field-column">
                        {Array.from({ length: count }, (_, field) => <div key={field} className="coordinator-profile-field coordinator-profile-skeleton-field">
                            <span className="acl-skeleton-line coordinator-profile-skeleton-icon" />
                            <div>
                                <span className="acl-skeleton-line coordinator-profile-skeleton-label" />
                                <span className="acl-skeleton-line coordinator-profile-skeleton-value" />
                            </div>
                        </div>)}
                    </div>)}
                </div>
                {showTerm && <span className="acl-skeleton-line coordinator-profile-skeleton-term" />}
                <div className="coordinator-profile-actions">
                    {Array.from({ length: actionCount }, (_, i) => <span key={i} className="acl-skeleton-line" />)}
                </div>
            </div>}
        </section>;
}
