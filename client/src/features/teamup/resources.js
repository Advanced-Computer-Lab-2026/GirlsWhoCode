import { useEffect, useState } from 'react';
import http from '../../api/http.js';
import { cairoDate } from '../extra-hours/presentation.js';

export const base = '/student/teamup';
export const discoverPath = `${base}/discover`;
export const categoryLabels = { ACADEMIC: 'Academic project', COMPETITION: 'Competition', HACKATHON: 'Hackathon', PERSONAL: 'Personal project' };
export const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const formatDate = cairoDate;
export const splitTags = (value) => value.split(',').map(tag => tag.trim()).filter(Boolean);
export const joinTags = (values = []) => values.join(', ');

const cairoParts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function toCairoInput(value) {
    if (!value) return '';
    const fields = Object.fromEntries(cairoParts.formatToParts(new Date(value)).map(part => [part.type, part.value]));
    return `${fields.year}-${fields.month}-${fields.day}T${fields.hour}:${fields.minute}`;
}

export function fromCairoInput(local) {
    if (!local) throw new Error('Enter a date and time.');
    const desired = Date.parse(`${local}:00Z`);
    let candidate = desired;
    for (let attempt = 0; attempt < 3 && Number.isFinite(candidate); attempt++) {
        const date = new Date(candidate);
        const current = toCairoInput(date);
        if (current === local) return date.toISOString();
        candidate += desired - Date.parse(`${current}:00Z`);
    }
    throw new Error('Choose a valid Cairo date and time.');
}

export const teamUp = async (path, { method = 'get', data, signal } = {}) =>
    (await http.request({ url: path === '/course-catalogue' ? '/course-filter-options' : `/teamup${path}`, method, data, signal })).data.data;

export function errorMessage(error) {
    const details = error?.response?.data?.error;
    if (details?.errors?.length) return details.errors.map(item => [item.field, item.message].filter(Boolean).join(' — ')).join(' ');
    return details?.message ?? error?.message ?? 'Something went wrong. Try again.';
}

export function useTeamUp(path, refresh = 0) {
    const [result, setResult] = useState(null);
    useEffect(() => {
        if (!path) return;
        const controller = new AbortController();
        teamUp(path, { signal: controller.signal }).then(data => {
            if (!controller.signal.aborted) setResult({ path, refresh, data });
        }).catch(error => {
            if (!controller.signal.aborted) setResult({ path, refresh, error: errorMessage(error) });
        });
        return () => controller.abort();
    }, [path, refresh]);
    return !path ? {} : result?.path === path && result.refresh === refresh ? result : { loading: true };
}


export const categoryDescriptions = {
    ACADEMIC: 'Course-related and university academic work',
    COMPETITION: 'Competitive events and challenges',
    HACKATHON: 'Time-limited innovation and development events',
    PERSONAL: 'Independent ideas and passion projects',
};
export const roleSuggestions = ['Frontend Developer', 'Backend Developer', 'Full Stack Developer', 'UI/UX Designer',
    'Project Manager', 'Data Analyst', 'AI/ML Developer', 'Embedded Systems Developer', 'Researcher', 'Tester'];
export const skillSuggestions = ['Python', 'React', 'Java', 'C++', 'SQL', 'Git', 'Figma', 'Node.js', 'MATLAB'];
export const interestSuggestions = ['Accessibility', 'Robotics', 'Sustainability', 'Education', 'Data visualization', 'Game development'];

export function profileProgress(profile = {}) {
    return [
        { label: 'Technical skills', complete: Boolean(profile.skills?.length) },
        { label: 'Preferred roles', complete: Boolean(profile.preferredRoles?.length) },
        { label: 'Interests', complete: Boolean(profile.interests?.length) },
        { label: 'Project experience', complete: Boolean(profile.experience?.trim()) },
        { label: 'Meeting availability', complete: Boolean(profile.availability?.length) },
    ];
}

export function useDebouncedValue(value, delay = 280) {
    const [settled, setSettled] = useState(value);
    useEffect(() => {
        const timeout = setTimeout(() => setSettled(value), delay);
        return () => clearTimeout(timeout);
    }, [value, delay]);
    return settled;
}
