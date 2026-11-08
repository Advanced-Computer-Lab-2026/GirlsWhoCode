import { useEffect, useState } from 'react';

import {
  getAdvisingDirectoryOptions,
} from '../../api/advisingStudents.js';

import {
  getStaffSlotChangeRequests,
} from '../../api/staffSlotChangeRequests.js';

const emptyFilters = {
  status: '',
  advisorId: '',
  courseCode: '',
  dateFrom: '',
  dateTo: '',
};

export function useStaffSlotChangeRequests(role, searchInput = '') {
  const [query, setQuery] = useState({
    page: 1,
    search: '',
    ...emptyFilters,
  });

  const {
    page,
    search,
    status: requestStatus,
    advisorId,
    courseCode,
    dateFrom,
    dateTo,
  } = query;

  const filterError = dateFrom && dateTo && dateFrom > dateTo
    ? 'From date must not be after To date.'
    : '';

  const [reloadKey, setReloadKey] = useState(0);

  const [options, setOptions] = useState({
    advisors: [],
    loading: true,
    error: '',
  });

  const [resource, setResource] = useState({
    status: 'loading',
    data: [],
    meta: null,
    error: '',
  });

  // Reuse the existing advisor-directory options endpoint.
  useEffect(() => {
    const controller = new AbortController();

    async function loadOptions() {
      setOptions({
        advisors: [],
        loading: true,
        error: '',
      });

      try {
        const result = await getAdvisingDirectoryOptions({
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        setOptions({
          advisors: result.data.advisors,
          loading: false,
          error: '',
        });
      } catch (error) {
        if (controller.signal.aborted) return;

        setOptions({
          advisors: [],
          loading: false,
          error:
            error.response?.data?.error?.message ??
            'Unable to load advisor choices.',
        });
      }
    }

    loadOptions();

    return () => controller.abort();
  }, [role, reloadKey]);

  // Keep live search and preserve any selected filters.
  useEffect(() => {
    const nextSearch = searchInput.trim();

    if (nextSearch === search) return;

    const timer = setTimeout(() => {
      setQuery((current) => ({
        ...current,
        page: 1,
        search: nextSearch,
      }));
    }, nextSearch ? 300 : 0);

    return () => clearTimeout(timer);
  }, [searchInput, search]);

  useEffect(() => {
    // Do not send an invalid date range to the server.
    if (filterError) return;

    const controller = new AbortController();

    async function loadRequests() {
      setResource({
        status: 'loading',
        data: [],
        meta: null,
        error: '',
      });

      try {
        const result = await getStaffSlotChangeRequests(
          {
            page,
            pageSize: 20,
            search,
            status: requestStatus,
            advisorId,
            courseCode,
            dateFrom,
            dateTo,
          },
          controller.signal,
        );

        if (controller.signal.aborted) return;

        const lastPage = Math.max(result.meta.totalPages, 1);

        if (page > lastPage) {
          setQuery((current) => ({
            ...current,
            page: lastPage,
          }));
          return;
        }

        setResource({
          status: 'success',
          data: result.data,
          meta: result.meta,
          error: '',
        });
      } catch (error) {
        if (controller.signal.aborted) return;

        setResource({
          status: 'error',
          data: [],
          meta: null,
          error:
            error.response?.data?.error?.message ??
            'Unable to load slot-change requests. Please try again.',
        });
      }
    }

    loadRequests();

    return () => controller.abort();
  }, [
    page,
    search,
    requestStatus,
    advisorId,
    courseCode,
    dateFrom,
    dateTo,
    filterError,
    reloadKey,
    role,
  ]);

  function setFilter(name, value) {
    if (!Object.hasOwn(emptyFilters, name)) return;

    setQuery((current) => ({
      ...current,
      [name]: value,
      page: 1,
    }));
  }

  function clearFilters() {
    setQuery((current) => ({
      ...current,
      ...emptyFilters,
      page: 1,
    }));
  }

  function setPage(value) {
    setQuery((current) => ({
      ...current,
      page: typeof value === 'function'
        ? value(current.page)
        : value,
    }));
  }

  function refresh() {
    setReloadKey((current) => current + 1);
  }

  return {
    ...resource,
    page,
    search,
    filters: {
      status: requestStatus,
      advisorId,
      courseCode,
      dateFrom,
      dateTo,
    },
    filterError,
    options,
    setFilter,
    clearFilters,
    setPage,
    refresh,
  };
}