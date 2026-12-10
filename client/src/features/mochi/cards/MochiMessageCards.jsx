import { BookOpen, CalendarDays, ChartColumn, ChevronDown, ClipboardList } from 'lucide-react';
import { Card } from '../../../components/ui/card.jsx';
import { readLiveCards, readPreviewCards } from './cardData.js';
import ScheduleCard from './ScheduleCard.jsx';
import CourseCard from './CourseCard.jsx';
import RequestCard from './RequestCard.jsx';
import StatisticsCard from './StatisticsCard.jsx';
import AcademicDetailCard from './AcademicDetailCard.jsx';

const views = {
    schedule: { Icon: CalendarDays, Body: ScheduleCard },
    course: { Icon: BookOpen, Body: CourseCard },
    request: { Icon: ClipboardList, Body: RequestCard },
    statistics: { Icon: ChartColumn, Body: StatisticsCard },
    academic_detail: { Icon: BookOpen, Body: AcademicDetailCard },
    navigation: { Icon: BookOpen, Body: () => null },
};

export default function MochiMessageCards({ message, role, preview = true, onNavigate }) {
    if (message?.role !== 'assistant') return null;
    const cards = preview ? readPreviewCards(message.cards, role) : readLiveCards(message.cards, role);
    if (!cards.length) return null;

    return (
        <ul className="mochi-message-cards" aria-label={preview ? "Fictional preview cards" : "Academic cards"}>
            {cards.map(({ type, title, data, navigationState, path }, index) => {
                const { Icon, Body } = views[type];
                return (
                    <li key={index}>
                        <Card size="sm" className="mochi-message-card">
                            <details open>
                                <summary>
                                    <h3>
                                        <Icon size={16} aria-hidden="true" />
                                        <span>{title}</span>
                                        <ChevronDown className="mochi-card-chevron" size={16} aria-hidden="true" />
                                    </h3>
                                </summary>
                                <div className="mochi-card-content">
                                    {preview && <p className="mochi-card-label">Fictional preview</p>}
                                    {!(type === 'statistics' && !preview && path && !data.metrics.length && !data.students) && <Body {...data} />}
                                    {!preview && path && onNavigate && <button type="button" className="mochi-card-link" onClick={() => onNavigate(path)}>{type === 'navigation' ? 'Open page' : type === 'statistics' ? 'Open related page' : type === 'course' ? 'Open registered courses' : type === 'request' ? 'Open schedule to view requests' : 'Open schedule'}</button>}
                                    {navigationState === 'inactive' && (
                                        <p className="mochi-card-muted">Navigation is unavailable in preview.</p>
                                    )}
                                </div>
                            </details>
                        </Card>
                    </li>
                );
            })}
        </ul>
    );
}
