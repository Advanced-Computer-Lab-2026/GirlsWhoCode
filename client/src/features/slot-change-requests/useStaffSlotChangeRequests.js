
import { useEffect, useState } from "react";

import {
  getAdvisingDirectoryOptions,
} from "../../api/advisingStudents.js";

import {
  getStaffSlotChangeRequests,
} from "../../api/staffSlotChangeRequests.js";

import {
  getCourseFilterOptions,
} from "../../api/courseFilterOptions.js";

const emptyFilters = {
  status: "",
  advisorId: "",
  courseCode: "",
  dateFrom: "",
  dateTo: "",
};

function normalizeCourseOptions(courses = []) {
  if (!Array.isArray(courses)) return [];

  const normalized = courses
    .map((course) => {
      if (typeof course === "string") {
        return {
          value: course,
          label: course,
        };
      }

      if (!course || typeof course !== "object") {
        return null;
      }

      const value =
        course.value ??
        course.code ??
        course.courseCode;

      if (!value) return null;

      return {
        value: String(value),
        label: String(
          course.label ??
          course.code ??
          course.courseCode ??
          course.name ??
          value
        ),
      };
    })
    .filter(Boolean);

  return Array.from(
    new Map(
      normalized.map((course) => [
        course.value,
        course,
      ])
    ).values()
  ).sort((a, b) =>
    a.label.localeCompare(b.label, undefined, {
      numeric: true,
    })
  );
}

export function useStaffSlotChangeRequests(
  role,
  searchInput = ""
) {
  const isCoordinator =
    String(role).toLowerCase() === "coordinator";

  const [query, setQuery] = useState({
    page: 1,
    search: "",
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

  const filterError =
    dateFrom && dateTo && dateFrom > dateTo
      ? "From date must not be after To date."
      : "";

  const [reloadKey, setReloadKey] = useState(0);

  const [options, setOptions] = useState({
    advisors: [],
    courses: [],
    loading: true,
    error: "",
  });

  const [resource, setResource] = useState({
    status: "loading",
    data: [],
    meta: null,
    error: "",
  });

  // Load available filter choices.
 
useEffect(() => {
  const controller = new AbortController();

  async function loadOptions() {
    setOptions({
      advisors: [],
      courses: [],
      loading: true,
      error: "",
    });

    try {
      const [advisorResult, courseResult] =
        await Promise.all([
          role === "coordinator"
            ? getAdvisingDirectoryOptions({
                signal: controller.signal,
              })
            : Promise.resolve(null),

          getCourseFilterOptions({
            signal: controller.signal,
          }),
        ]);

      if (controller.signal.aborted) return;

      setOptions({
        advisors:
          advisorResult?.data?.advisors ?? [],
        courses:
          courseResult?.data ?? [],
        loading: false,
        error: "",
      });
    } catch (error) {
      if (controller.signal.aborted) return;

      setOptions({
        advisors: [],
        courses: [],
        loading: false,
        error:
          error.response?.data?.error?.message ??
          "Unable to load filter choices.",
      });
    }
  }

  loadOptions();

  return () => controller.abort();
}, [role, reloadKey]);


  // Live search.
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

  // Load requests.
  useEffect(() => {
    if (filterError) return;

    const controller = new AbortController();

    async function loadRequests() {
      setResource({
        status: "loading",
        data: [],
        meta: null,
        error: "",
      });

      try {
        const result =
          await getStaffSlotChangeRequests(
            {
              page,
              pageSize: isCoordinator ? 10 : 20,
              search,
              status: requestStatus,
              advisorId: isCoordinator
                ? advisorId
                : "",
              courseCode,
              dateFrom,
              dateTo,
            },
            controller.signal
          );

        if (controller.signal.aborted) return;

        const lastPage = Math.max(
          result.meta?.totalPages ?? 1,
          1
        );

        if (page > lastPage) {
          setQuery((current) => ({
            ...current,
            page: lastPage,
          }));
          return;
        }

        setResource({
          status: "success",
          data: result.data ?? [],
          meta: result.meta ?? null,
          error: "",
        });
      } catch (error) {
        if (controller.signal.aborted) return;

        setResource({
          status: "error",
          data: [],
          meta: null,
          error:
            error.response?.data?.error?.message ??
            "Unable to load slot-change requests. Please try again.",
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
    isCoordinator,
  ]);

  function setFilter(name, value) {
    if (!Object.hasOwn(emptyFilters, name)) return;

    if (name === "advisorId" && !isCoordinator) {
      return;
    }

    setQuery((current) => ({
      ...current,
      [name]: value,
      page: 1,
    }));
  }

  // Apply all filters in one state update.
  function applyFilters(nextFilters = {}) {
    setQuery((current) => ({
      ...current,
      ...emptyFilters,
      status: nextFilters.status ?? "",
      advisorId: isCoordinator
        ? nextFilters.advisorId ?? ""
        : "",
      courseCode: nextFilters.courseCode ?? "",
      dateFrom: nextFilters.dateFrom ?? "",
      dateTo: nextFilters.dateTo ?? "",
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
      page:
        typeof value === "function"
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
      advisorId: isCoordinator ? advisorId : "",
      courseCode,
      dateFrom,
      dateTo,
    },
    filterError,
    options,
    setFilter,
    applyFilters,
    clearFilters,
    setPage,
    refresh,
  };
}
