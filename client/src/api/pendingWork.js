
import http from "./http.js";

export async function getPendingWork(criteria = {}, { signal } = {}) {
  const params = Object.fromEntries(
    Object.entries(criteria).filter(
      ([, value]) => value !== "" && value !== undefined && value !== null,
    ),
  );

  const response = await http.get("/coordinator/pending-work", {
    params,
    signal,
  });

  return response.data;
}
