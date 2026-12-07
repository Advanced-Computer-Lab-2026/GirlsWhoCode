import { BookOpen, CalendarDays, ChartColumn, ChevronDown, ClipboardList } from 'lucide-react';
import { Card } from '../../../components/ui/card.jsx';
import { readPreviewCards } from './cardData.js';
import ScheduleCard from './ScheduleCard.jsx';
import CourseCard from './CourseCard.jsx';
import RequestCard from './RequestCard.jsx';
import StatisticsCard from './StatisticsCard.jsx';

const views = {
    schedule: { Icon: CalendarDays, Body: ScheduleCard },
    course: { Icon: BookOpen, Body: CourseCard },
    request: { Icon: ClipboardList, Body: RequestCard },
    statistics: { Icon: ChartColumn, Body: StatisticsCard },
};

export default function MochiMessageCards({ message, role }) {
    if (message?.role !== 'assistant') return null;
    const cards = readPreviewCards(message.cards, role);
    if (!cards.length) return null;

    return (
        <ul className="mochi-message-cards" aria-label="Fictional preview cards">
            {cards.map(({ type, title, data, navigationState }, index) => {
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
                                    <p className="mochi-card-label">Fictional preview</p>
                                    <Body {...data} />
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
