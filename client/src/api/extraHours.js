import http from './http.js';

const base = '/extra-hours-requests';

export const listExtraHours = async (params, { signal } = {}) =>
  (await http.get(base, { params, signal })).data;

export const getExtraHours = async (id, { signal } = {}) =>
  (
    await http.get(`${base}/${encodeURIComponent(id)}`, {
      signal,
    })
  ).data;

export const getExtraHoursContext = async (
  studentId,
  termId,
  { signal } = {},
) =>
  (
    await http.get(`${base}/context`, {
      params: { studentId, termId },
      signal,
    })
  ).data;

export const getExtraHoursOptions = async ({ signal } = {}) =>
  (
    await http.get(`${base}/filter-options`, {
      signal,
    })
  ).data;

export const createExtraHours = async (
  input,
  { signal } = {},
) =>
  (
    await http.post(base, input, {
      signal,
    })
  ).data;

export const decideExtraHours = async (
  id,
  input,
  { signal } = {},
) =>
  (
    await http.post(
      `${base}/${encodeURIComponent(id)}/decision`,
      input,
      {
        signal,
      },
    )
  ).data;

export const getExtraHoursTerms = async ({ signal } = {}) =>
  (
    await http.get('/academic-terms', {
      signal,
    })
  ).data;

export async function getMyExtraHoursFinancialHistory({
  page = 1,
  pageSize = 20,
} = {}) {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });

  const response = await fetch(
    `/api/extra-hours-financial-records/mine?${params.toString()}`,
    {
      method: "GET",
      credentials: "include",
      headers: {
        Accept: "application/json",
      },
    },
  );

  const payload = await response.json();

  if (!response.ok) {
    throw new Error(
      payload?.error?.message ??
        payload?.message ??
        "Failed to load extra-hours financial history.",
    );
  }

  return payload.data;
}

export async function getAllExtraHoursFinancialRecords({
  page = 1,
  pageSize = 20,
  search = "",
  fromDate = "",
  toDate = "",
  settlementOption = "",
  status = "",
} = {}, { signal } = {}) {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });

  if (search.trim()) {
    params.set("search", search.trim());
  }

  if (fromDate) {
    params.set("fromDate", fromDate);
  }

  if (toDate) {
    params.set("toDate", toDate);
  }

  if (settlementOption) {
    params.set(
      "settlementOption",
      settlementOption,
    );
  }

  if (status) {
    params.set("status", status);
  }

  const response = await fetch(
    `/api/extra-hours-financial-records?${params.toString()}`,
    {
      method: "GET",
      signal,
      credentials: "include",
      headers: {
        Accept: "application/json",
      },
    },
  );

  const payload = await response.json();

  if (!response.ok) {
    throw new Error(
      payload?.error?.message ??
        payload?.message ??
        "Failed to load extra-hours financial records.",
    );
  }

  return payload.data;
}
export async function getExtraHoursFinancialRecordDetails(recordId, { signal } = {}) {
  const response = await fetch(
    `/api/extra-hours-financial-records/${encodeURIComponent(recordId)}`,
    {
      method: "GET",
      cache: "no-store",
      signal,
      credentials: "include",
      headers: {
        Accept: "application/json",
      },
    },
  );

  const payload = await response.json();

  if (!response.ok) {
    throw new Error(
      payload?.error?.message ??
        payload?.message ??
        "Failed to load financial record details.",
    );
  }

  return payload.data;
}
export async function reverseExtraHoursFinancialRecord(
  recordId,
  reason,
) {
  const csrfResponse = await fetch(
    "/api/auth/csrf-token",
    {
      method: "GET",
      credentials: "include",
      headers: {
        Accept: "application/json",
      },
    },
  );

  const csrfPayload = await csrfResponse.json();

  if (!csrfResponse.ok) {
    throw new Error(
      csrfPayload?.error?.message ??
        "Failed to obtain CSRF token.",
    );
  }

  const csrfToken =
    csrfPayload?.data?.csrfToken;

  if (!csrfToken) {
    throw new Error(
      "CSRF token is unavailable.",
    );
  }

  const response = await fetch(
    `/api/extra-hours-financial-records/${encodeURIComponent(
      recordId,
    )}/reverse`,
    {
      method: "POST",
      credentials: "include",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-CSRF-Token": csrfToken,
      },
      body: JSON.stringify({
        reason,
      }),
    },
  );

  const payload = await response.json();

  if (!response.ok) {
    throw new Error(
      payload?.error?.message ??
        payload?.message ??
        "Failed to reverse financial action.",
    );
  }

  return payload.data;
}
export async function exportExtraHoursFinancialRecords({
  search = "",
  fromDate = "",
  toDate = "",
  settlementOption = "",
  status = "",
} = {}) {
  const params = new URLSearchParams();

  if (search.trim()) {
    params.set("search", search.trim());
  }

  if (fromDate) {
    params.set("fromDate", fromDate);
  }

  if (toDate) {
    params.set("toDate", toDate);
  }

  if (settlementOption) {
    params.set(
      "settlementOption",
      settlementOption,
    );
  }

  if (status) {
    params.set("status", status);
  }

  const query = params.toString();

  const response = await fetch(
    `/api/extra-hours-financial-records/export${
      query ? `?${query}` : ""
    }`,
    {
      method: "GET",
      credentials: "include",
      headers: {
        Accept: "text/csv",
      },
    },
  );

  if (!response.ok) {
    let message =
      "Failed to export extra-hours financial records.";

    try {
      const payload =
        await response.json();

      message =
        payload?.error?.message ??
        payload?.message ??
        message;
    } catch {
      // Keep the default message if the response is not JSON.
    }

    throw new Error(message);
  }

  const blob = await response.blob();

  const disposition =
    response.headers.get(
      "Content-Disposition",
    );

  const filenameMatch =
    disposition?.match(
      /filename="?([^"]+)"?/i,
    );

  const filename =
    filenameMatch?.[1] ??
    "extra-hours-financial-records.csv";

  const url =
    window.URL.createObjectURL(
      blob,
    );

  const link =
    document.createElement("a");

  link.href = url;
  link.download = filename;

  document.body.appendChild(
    link,
  );

  link.click();
  link.remove();

  window.URL.revokeObjectURL(
    url,
  );
}
export const getExtraHoursHistory = async (id, { signal } = {}) =>
  (await http.get(`${base}/${encodeURIComponent(id)}/history`, { signal })).data;
export const withdrawExtraHours = async (id, input, { signal } = {}) =>
  (await http.post(`${base}/${encodeURIComponent(id)}/withdraw`, input, { signal })).data;
