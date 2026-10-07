import api from '../lib/api.js';

export async function lookupAdvisor(gucEmail) {
  try {
    const response = await api.get('/advisors/lookup', {
      params: {
        gucEmail,
      },
    });

    return response.data.data;
  } catch (error) {
    throw new Error(
      error.response?.data?.error?.message || 'Unable to find advisor.',
    );
  }
}

export async function removeAdvisor(gucEmail) {
  try {
    const response = await api.patch('/advisors/remove', {
      gucEmail,
    });

    return response.data.data;
  } catch (error) {
    throw new Error(
      error.response?.data?.error?.message || 'Unable to remove advisor.',
    );
  }
}

export async function assignAdvisor(
  studentGucEmail,
  advisorGucEmail,
) {
  try {
    const response = await api.patch(
      '/advising-students/advisor',
      {
        studentGucEmail,
        advisorGucEmail,
      },
    );

    return response.data.data;
  } catch (error) {
    throw new Error(
      error.response?.data?.error?.message ||
        'Unable to assign advisor.',
    );
  }
}

export async function getMyAssignedAdvisor() {
  try {
    const response = await api.get(
      '/advising-students/me/advisor',
    );

    return response.data.data;
  } catch (error) {
    throw new Error(
      error.response?.data?.error?.message ||
        'Unable to load your assigned advisor.',
    );
  }
}