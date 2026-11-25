const aboutByRole = new Map([
  ['COORDINATOR', 'Responsible for managing academic scheduling and supporting the scheduling workflows across students, advisors, and departments.'],
  ['ADVISOR', 'Supports students through academic advising, course planning, and scheduling workflows.'],
  ['ADMINISTRATOR', 'Supports the administration of academic scheduling, university records, and system operations.'],
  ['NORMAL_STUDENT', 'Uses assigned schedules and university academic records to stay informed about courses and academic progress.'],
  ['ADVISING_STUDENT', 'Works with an academic advisor to plan courses and review schedules.'],
  ['STUDENT', 'Uses academic records and scheduling tools to stay informed about courses and academic progress.'],
]);

export function formatProfileValue(value) {
  if (value == null || value === '') return '—';
  return String(value).split('_').map(part => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()).join(' ');
}

export function profilePresentation(account) {
  const role = account?.role;
  // /auth/me returns a classified role. /profile/me returns STUDENT plus studentType.
  const roleKey = role === 'STUDENT' && ['NORMAL', 'ADVISING'].includes(account.studentType)
    ? `${account.studentType}_STUDENT`
    : role;
  const student = ['STUDENT', 'NORMAL_STUDENT', 'ADVISING_STUDENT'].includes(roleKey);
  const fullName = account?.fullName?.trim();

  return {
    name: fullName || 'Your profile',
    initials: fullName
      ? fullName.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()
      : '—',
    email: account?.gucEmail,
    role: roleKey ? formatProfileValue(roleKey) : 'University account',
    roleKey,
    about: aboutByRole.get(roleKey) ?? 'University account details and academic scheduling information.',
    academic: student ? {
      studentNumber: account.studentNumber,
      studentType: account.studentType,
      major: account.major,
      currentSemester: account.currentSemester,
      academicStanding: account.academicStanding,
      scheduleStatus: account.scheduleStatus,
      assignedAdvisor: account.assignedAdvisor,
      advising: roleKey === 'ADVISING_STUDENT',
    } : null,
  };
}
