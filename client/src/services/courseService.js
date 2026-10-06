import api from '../lib/api.js';

export async function createCourse(courseData) {
  try {
    const response = await api.post('/courses', courseData);
    return response.data.data;
  } catch (error) {
    throw new Error(
      error.response?.data?.error?.message ||
        'Unable to create course.',
    );
  }
}

export async function getCourses(page = 1, pageSize = 20) {
  try {
    const response = await api.get('/courses', {
      params: {
        page,
        pageSize,
      },
    });

    return response.data;
  } catch (error) {
    throw new Error(
      error.response?.data?.error?.message ||
        'Unable to load courses.',
    );
  }
}

export async function getCourse(courseId) {
  try {
    const response = await api.get(
      `/courses/${courseId}`,
    );

    return response.data.data;
  } catch (error) {
    throw new Error(
      error.response?.data?.error?.message ||
        'Unable to load course.',
    );
  }
}

export async function updateCourse(
  courseId,
  courseData,
) {
  try {
    const response = await api.patch(
      `/courses/${courseId}`,
      courseData,
    );

    return response.data.data;
  } catch (error) {
    throw new Error(
      error.response?.data?.error?.message ||
        'Unable to update course.',
    );
  }
}

export async function deleteCourse(courseId) {
  try {
    await api.delete(`/courses/${courseId}`);
  } catch (error) {
    throw new Error(
      error.response?.data?.error?.message ||
        'Unable to delete course.',
    );
  }
}