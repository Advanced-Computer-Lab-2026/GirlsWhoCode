import { useId, useRef, useState } from 'react';
import { Popover } from '@base-ui/react/popover';
import { Select } from '@base-ui/react/select';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Check } from 'lucide-react';
import { DayPicker } from 'react-day-picker';

function toDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return undefined;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(0);
  date.setHours(0, 0, 0, 0);
  date.setFullYear(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? date : undefined;
}

function toValue(date) {
  return date ? `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : '';
}

function CalendarSelect({ label, value, options, onChange, theme }) {
  return (
    <Select.Root value={value} onValueChange={(next) => { if (next != null) onChange(next); }}>
      <Select.Trigger type="button" className="admin-calendar-select-trigger" aria-label={label}>
        <Select.Value>{options.find((option) => option.value === value)?.label}</Select.Value>
        <Select.Icon><ChevronDown size={14} /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner align="start" sideOffset={4} alignItemWithTrigger={false}
          className="admin-calendar-select-positioner" data-filter-dropdown-portal="true">
          <Select.Popup className="admin-calendar-select-popup" data-admin-calendar-theme={theme}>
            <Select.List>
              {options.map((option) => (
                <Select.Item key={option.value} value={option.value} className="admin-calendar-select-item">
                  <Select.ItemText>{option.label}</Select.ItemText>
                  <Select.ItemIndicator><Check size={14} /></Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}

// Keep the actual date input and its validity API available to existing forms.
export default function AdminDatePicker({ ref, value = '', onChange, onInput, min, max, disabled, readOnly, ...props }) {
  const inputRef = useRef(null);
  const anchorRef = useRef(null);
  const popupId = useId();
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState('');
  const [month, setMonth] = useState(new Date());
  const selected = toDate(value);
  const today = toDate(toValue(new Date()));
  const minimum = toDate(min);
  const maximum = toDate(max);
  const startMonth = minimum ?? new Date(Math.min(today.getFullYear() - 100, selected?.getFullYear() ?? Infinity), 0, 1);
  const endMonth = maximum ?? new Date(Math.max(today.getFullYear() + 25, selected?.getFullYear() ?? 0), 11, 31);
  const unavailable = (date) => Boolean((minimum && date < minimum) || (maximum && date > maximum));

  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const firstMonth = new Date(startMonth.getFullYear(), startMonth.getMonth(), 1);
  const lastMonth = new Date(endMonth.getFullYear(), endMonth.getMonth(), 1);
  const monthAllowed = (date) => date >= firstMonth && date <= lastMonth;
  const months = Array.from({ length: 12 }, (_, index) => ({
    value: String(index), label: new Date(year, index, 1).toLocaleString('en', { month: 'long' }),
  })).filter((option) => monthAllowed(new Date(year, Number(option.value), 1)));
  const years = Array.from({ length: endMonth.getFullYear() - startMonth.getFullYear() + 1 }, (_, index) => {
    const value = String(startMonth.getFullYear() + index);
    return { value, label: value };
  });
  const moveMonth = (offset) => new Date(year, monthIndex + offset, 1);
  function changeYear(next) {
    const target = new Date(Number(next), monthIndex, 1);
    setMonth(target < firstMonth ? firstMonth : target > lastMonth ? lastMonth : target);
  }

  function changeOpen(next) {
    if (next) {
      if (disabled || readOnly || inputRef.current?.matches(':disabled')) return;
      const initial = selected ?? today;
      setMonth(initial < startMonth ? startMonth : initial > endMonth ? endMonth : initial);
      const workspace = anchorRef.current?.closest('[data-workspace-theme]')
        ?? (anchorRef.current?.closest('.action-dialog')
          ? document.querySelector('.guc-app-layout[data-workspace-theme]') : null);
      setTheme(workspace?.getAttribute('data-workspace-theme') ?? '');
    }
    setOpen(next);
  }

  function choose(date) {
    if (date && unavailable(date)) return;
    const input = inputRef.current;
    if (!input || input.matches(':disabled') || readOnly) return;
    input.value = toValue(date);
    const event = { target: input, currentTarget: input };
    if (onChange) onChange(event);
    else onInput?.(event);
    setOpen(false);
  }

  return (
    <Popover.Root open={open} onOpenChange={changeOpen}>
      <div className="admin-date-picker" ref={anchorRef}>
        <input {...props} ref={(element) => {
          inputRef.current = element;
          if (typeof ref === 'function') ref(element);
          else if (ref) ref.current = element;
        }} type="date" value={value} min={min} max={max} disabled={disabled} readOnly={readOnly}
          onClick={() => { if (!open) changeOpen(true); }}
          onKeyDown={(event) => {
            if (event.altKey && event.key === 'ArrowDown') {
              event.preventDefault();
              changeOpen(true);
            }
          }}
          onChange={onChange} onInput={onInput} />
        <Popover.Trigger type="button" className="admin-date-picker-trigger" disabled={disabled || readOnly}
          aria-label="Open calendar" aria-controls={open ? popupId : undefined}>
          <CalendarDays size={18} aria-hidden="true" />
        </Popover.Trigger>
      </div>
      <Popover.Portal>
        <Popover.Positioner anchor={inputRef} positionMethod="fixed" side="bottom" align="start" sideOffset={6}
          collisionAvoidance={{ side: 'flip', align: 'shift', fallbackAxisSide: 'none' }}
          className="admin-date-picker-positioner" data-filter-dropdown-portal="true">
          <Popover.Popup id={popupId} aria-label="Choose a date" data-admin-calendar-theme={theme}
            className="admin-date-picker-popup" initialFocus={false}>
            <div className="admin-calendar-header">
              <button type="button" aria-label="Previous month" disabled={!monthAllowed(moveMonth(-1))} onClick={() => setMonth(moveMonth(-1))}><ChevronLeft size={17} /></button>
              <CalendarSelect label="Month" value={String(monthIndex)} options={months} theme={theme} onChange={(next) => setMonth(new Date(year, Number(next), 1))} />
              <CalendarSelect label="Year" value={String(year)} options={years} theme={theme} onChange={changeYear} />
              <button type="button" aria-label="Next month" disabled={!monthAllowed(moveMonth(1))} onClick={() => setMonth(moveMonth(1))}><ChevronRight size={17} /></button>
            </div>
            <DayPicker mode="single" selected={selected} onSelect={(date, triggerDate) => choose(date ?? triggerDate)}
              month={month} onMonthChange={setMonth} startMonth={startMonth} endMonth={endMonth}
              captionLayout="label" hideNavigation showOutsideDays fixedWeeks
              disabled={unavailable} />
            <div className="admin-date-picker-footer">
              <button type="button" onClick={() => choose(undefined)}>Clear</button>
              <button type="button" disabled={unavailable(today)} onClick={() => choose(today)}>Today</button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
