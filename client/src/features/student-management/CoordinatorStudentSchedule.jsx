import DirectoryTabs from '@/components/advising/DirectoryTabs.jsx';

export default function CoordinatorStudentSchedule({ view, advising, toTab, returnState, isAdmin = false }) {
    // A single destination needs no secondary navigation card.
    if (!advising) return null;
    const views = [
        { id: 'schedule', label: advising || isAdmin ? 'Weekly schedule' : 'Standard schedule' },
        ...(advising ? [
            ...(!isAdmin ? [{ id: 'scheduling-review', label: 'Schedule & preferences' }] : []),
            { id: 'schedule-activity-history', label: 'Schedule history' },
        ] : []),
    ].map(tab => ({ ...tab, to: toTab(tab.id), state: returnState }));

    return <div className="workspace-records-heading student-schedule-navigation">
        <DirectoryTabs variant="workspace" views={views} selectedId={view} label="Student schedule sections" />
    </div>;
}
