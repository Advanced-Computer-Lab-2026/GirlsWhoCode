import { Tabs } from '@base-ui/react/tabs';
import { BookOpen, FlaskConical, Users } from 'lucide-react';

export const TEACHING_TYPES = [
  { type: 'LECTURE', label: 'Lectures', singular: 'Lecture', Icon: BookOpen },
  { type: 'LAB', label: 'Labs', singular: 'Lab', Icon: FlaskConical },
  { type: 'TUTORIAL', label: 'Tutorials', singular: 'Tutorial', Icon: Users },
];

export function teachingTypeLabel(type) {
  return TEACHING_TYPES.find(item => item.type === type)?.singular ?? 'Teaching';
}

export function TeachingSlotIcon({ type }) {
  const Icon = TEACHING_TYPES.find(item => item.type === type)?.Icon;
  return Icon ? <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" /> : null;
}

export function TeachingGroupTabs({ slots, value, onChange, disabled = false, children }) {
  return <Tabs.Root value={value} onValueChange={onChange} className="co-teaching-tabs">
    <Tabs.List className="co-teaching-tab-list" aria-label="Teaching slot types">
      {TEACHING_TYPES.map(({ type, label, Icon }) => {
        const count = slots.filter(slot => slot.type === type).length;
        return <Tabs.Tab key={type} value={type} disabled={disabled}
          className={({ active }) => `co-teaching-tab${active ? ' co-teaching-tab-active' : ''}`}>
          <Icon className="size-4" aria-hidden="true" />
          <span>{label}</span><span className="co-teaching-tab-count" aria-label={`${count} slots`}>{count}</span>
        </Tabs.Tab>;
      })}
    </Tabs.List>
    {TEACHING_TYPES.map(({ type }) => <Tabs.Panel key={type} value={type} className="co-teaching-tab-panel">
      {value === type && children(type)}
    </Tabs.Panel>)}
  </Tabs.Root>;
}
