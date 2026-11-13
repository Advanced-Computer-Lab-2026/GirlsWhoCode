import api from '../lib/api.js';

export async function createAcademicTerm(
  termData,
) {
  try {
    const response =
      await api.post(
        '/academic-terms',
        termData,
      );

    return response.data.data;
  } catch (error) {
    throw new Error(
      error.response?.data?.error
        ?.message ||
        'Unable to create academic term.',
      { cause: error },
    );
  }
}

export async function getAcademicTerms({ signal } = {}) {
  try {
    const response =
      await api.get(
        '/academic-terms',
        { signal, timeout: 12000 },
      );

    return response.data.data;
  } catch (error) {
    throw new Error(
      error.response?.data?.error
        ?.message ||
        'Unable to load academic terms.',
      { cause: error },
    );
  }
}

export async function getAcademicTermById(
  termId,
) {
  try {
    const response =
      await api.get(
        `/academic-terms/${termId}`,
      );

    return response.data.data;
  } catch (error) {
    throw new Error(
      error.response?.data?.error
        ?.message ||
        'Unable to load academic term.',
      { cause: error },
    );
  }
}

export async function getAcademicTerm(
  academicYear,
  season,
) {
  try {
    const response =
      await api.get(
        '/academic-terms',
        {
          params: {
            academicYear,
            season,
          },
        },
      );

    return response.data.data;
  } catch (error) {
    throw new Error(
      error.response?.data?.error
        ?.message ||
        'Unable to find academic term.',
      { cause: error },
    );
  }
}

export async function updateAcademicTerm(
  termId,
  termData,
) {
  try {
    const response =
      await api.patch(
        `/academic-terms/${termId}`,
        termData,
      );

    return response.data.data;
  } catch (error) {
    throw new Error(
      error.response?.data?.error
        ?.message ||
        'Unable to update academic term.',
      { cause: error },
    );
  }
}