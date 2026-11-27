import { Info } from 'lucide-react';
import { DAY_NAMES as DAYS } from '@/lib/weekdays';
import AnimatedStepper from '@/components/smoothui/animated-stepper';
import { Button } from '@/components/ui/button.jsx';
import { SkeletonLine } from './SchedulingContentSkeleton.jsx';

const LOADING_TERM_SELECT_STYLE = { width: '11.8rem' };
function TermStatusPlaceholder() {
    return <>
        <SkeletonLine width="8.6rem" height={21} style={{ borderRadius: 9999 }} />
        <SkeletonLine width="9.4rem" height={14} />
    </>;
}

// The loaded toolbar while the profile loads: same heading and term picker (disabled,
// as it is while terms load), so the planner below does not move.
function PreferencesToolbarSkeleton() {
    return (
        <header className="sp-toolbar">
            <h1>Scheduling preferences</h1>
            <div className="sp-term-bar" aria-hidden="true">
                <div className="sp-term-picker">
                    <label>Academic term</label>
                    <select disabled tabIndex={-1} style={LOADING_TERM_SELECT_STYLE}><option /></select>
                </div>
                <div className="sp-term-status"><TermStatusPlaceholder /></div>
            </div>
        </header>
    );
}

// Static step list, shared by the planner and its loading skeleton.
const PREFERENCE_STEPS = [
    { title: 'Your week', detail: 'Days you prefer, avoid or want off' },
    { title: 'Your hours', detail: 'Preferred and avoided time ranges' },
    { title: 'Course groups', detail: 'Groups you would like to join' },
    { title: 'What matters most', detail: 'Rank your priorities' },
    { title: 'Review & submit', detail: 'Check and send your preferences' },
];
// .sp-planner centres itself with auto margins; inside the loading grid that would shrink it,
// so the skeleton planner takes the full row like the loaded one.
const LOADING_PLANNER_STYLE = { width: '100%' };
// A placeholder box one text line tall, so recap chips keep the loaded height.
const TEXT_LINE_BOX = { display: 'flex', alignItems: 'center', height: '1lh' };
const PREFERENCES_GUIDANCE_NOTE = 'Preferences guide your advisor; they do not guarantee a particular schedule.';

function PreferencesPlannerSkeleton({ initial = false }) {
    return (
        <div className="sp-loading" role="status" aria-live="polite" aria-label="Loading scheduling preferences" aria-busy="true">
            <span className="sr-only">Loading scheduling preferences…</span>
            {initial && <div className="sp-loading-term" aria-hidden="true"><SkeletonLine width="min(270px, 48%)" height={27}/><SkeletonLine width="min(260px, 45%)" height={40}/></div>}
            {/* The loaded planner's first step with the shared stepper (read-only) and the
                real section classes, so it lines up at every width. Choices are placeholders. */}
            <div className="sp-planner" style={LOADING_PLANNER_STYLE} aria-hidden="true" inert>
                <nav className="sp-navigation sp-upstream-stepper">
                    <AnimatedStepper variant="vertical" currentStep={0}
                        steps={PREFERENCE_STEPS.map((item) => ({ label: item.title, description: item.detail }))} />
                    <div className="sp-navigation-note"><Info size={16}/><span>{PREFERENCES_GUIDANCE_NOTE}</span></div>
                </nav>
                <div className="sp-workspace">
                    <div className="sp-stage-content">
                        <fieldset disabled className="sp-edit-fields">
                            <section className="sp-section">
                                <div className="sp-section-intro"><h3>Which days work for you?</h3><p>You can select multiple preferences for each day.</p></div>
                                <div className="sp-week-table">
                                    <div className="sp-week-row sp-week-row-head"><span>Day</span><span>Prefer</span><span>Avoid</span><span>Day off</span></div>
                                    {DAYS.map((day) => (
                                        <div className="sp-week-row" key={day}>
                                            <strong>{day}</strong>
                                            {[0, 1, 2].map((choice) => (
                                                <span key={choice} className="sp-week-choice"><SkeletonLine width={20} height={20} style={{ borderRadius: '50%' }} /></span>
                                            ))}
                                        </div>
                                    ))}
                                </div>
                                <div className="sp-week-recap">{[0, 1, 2].map((item) => <span key={item}><span style={TEXT_LINE_BOX}><SkeletonLine width="3.4rem" height={12} /></span></span>)}</div>
                            </section>
                        </fieldset>
                    </div>
                    <footer className="sp-workspace-footer">
                        <Button type="button" variant="outline" disabled tabIndex={-1}>Back</Button>
                        <span className="sp-footer-status" />
                        <Button type="button" disabled tabIndex={-1}>Continue</Button>
                    </footer>
                </div>
            </div>
        </div>
    );
}


export { LOADING_TERM_SELECT_STYLE, TermStatusPlaceholder, PREFERENCE_STEPS, PREFERENCES_GUIDANCE_NOTE, PreferencesToolbarSkeleton, PreferencesPlannerSkeleton };
export default function PreferencesLoading() { return <main className="sp-page"><PreferencesToolbarSkeleton/><PreferencesPlannerSkeleton/></main>; }
