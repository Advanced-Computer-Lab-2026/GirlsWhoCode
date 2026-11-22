import http from './http.js';

export async function listStudents(criteria, { signal } = {}) {
    const params = Object.fromEntries(
        Object.entries(criteria).filter(
            ([, value]) => value !== '' && value !== undefined
        )
    );

    return (
        await http.get('/students', {
            params,
            signal,
        })
    ).data;
}

export async function getStudent(studentId, { signal } = {}) {
    return (
        await http.get(
            `/students/${encodeURIComponent(studentId)}`,
            { signal }
        )
    ).data;
}

export async function getStudentDirectoryOptions({ signal } = {}) {
    return (
        await http.get('/students/options', {
            signal,
        })
    ).data;
}

export async function getStudentRequests(studentId, { signal } = {}) {
    const { data } = await http.get(`/students/${encodeURIComponent(studentId)}/requests`, { signal });
    return data.data;
}
