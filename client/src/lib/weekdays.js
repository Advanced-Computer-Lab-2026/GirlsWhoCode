// Team rules / Req22 contract: stored day 1 = Monday, 7 = Sunday.
// Labels only: never rotate or migrate persisted day values.
export const DAY_NAMES = Object.freeze(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
export const WEEKDAYS = DAY_NAMES.map((label, index) => ({ value: index + 1, label }));
export const weekdayLabel = day => DAY_NAMES[day - 1] ?? `Day ${day}`;
