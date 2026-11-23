import { Link } from 'react-router-dom';
import DirectoryTabs from '@/components/advising/DirectoryTabs.jsx';
import { Button } from '@/components/ui/button.jsx';

export default function CoordinatorStudentSchedule({ view, advising, toTab, returnState }) {
    const views = [
        { id: 'schedule', label: advising ? 'Weekly schedule' : 'Standard schedule' },
        ...(advising ? [
            { id: 'scheduling-review', label: 'Schedule & preferences' },
            { id: 'schedule-activity-history', label: 'Schedule history' },
        ] : []),
    ].map(tab => ({ ...tab, to: toTab(tab.id), state: returnState }));

    return <div className="workspace-records-heading student-schedule-navigation">
        <DirectoryTabs variant="workspace" views={views} selectedId={view} label="Student schedule sections" />
        <Button size="sm" variant="outline" nativeButton={false}
            render={<Link to={toTab('mandatory-courses')} state={returnState} />}>
            View mandatory courses
        </Button>
    </div>;
}
