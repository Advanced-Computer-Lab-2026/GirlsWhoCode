export async function lookupAdvisor(gucEmail) {
  const response = await fetch(
    `/api/advisors/lookup?gucEmail=${encodeURIComponent(gucEmail)}`,
  );

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error?.message || 'Unable to find advisor.');
  }

  return result.data;
}