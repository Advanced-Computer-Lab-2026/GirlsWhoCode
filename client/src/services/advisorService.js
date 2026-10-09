

import api from '../lib/api.js';

export async function lookupAdvisor(gucEmail) {
  try {
    const response = await api.get('/advisors/lookup', {
      params: { gucEmail },
    });

    return response.data.data;
  } catch (error) {
    throw new Error(
      error.response?.data?.error?.message ||
        'Unable to find advisor.',
      { cause: error },
    );
  }
}

export async function addAdvisor(gucEmail) {
  try {
    const response = await api.patch('/advisors/add', {
      gucEmail,
    });

    return response.data.data;
  } catch (error) {
    throw new Error(
      error.response?.data?.error?.message ||
        'Unable to add advisor.',
      { cause: error },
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
      error.response?.data?.error?.message ||
        'Unable to remove advisor.',
      { cause: error },
    );
  }
}

export async function assignAdvisor(
  studentGucEmail,
  advisorGucEmail,
  action,
) {
  try {
    const response = await api.patch(
      '/advising-students/advisor',
      {
        studentGucEmail,
        advisorGucEmail,
        action,
      },
    );

    return response.data.data;
  } catch (error) {
    throw new Error(
      error.response?.data?.error?.message ||
        'Unable to assign or reassign advisor.',
      { cause: error },
    );
  }
}
