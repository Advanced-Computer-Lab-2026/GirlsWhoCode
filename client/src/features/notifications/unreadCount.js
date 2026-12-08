import { getUnreadNotificationCount } from '../../api/notifications.js';
import {
  fetchRevalidatingResource, invalidateRevalidatingResource, peekRevalidatingResource,
  revalidatingIdentity, revalidatingKey,
} from '../advising-directory/useDirectoryResource.js';

// One account-scoped unread count shared by the top bar and the inbox, so both show
// the same number and neither drops back to "no badge" while a refresh is running.
const RESOURCE = 'notifications:unread-count';

const validCount = (value) => (Number.isInteger(value) && value >= 0 ? value : null);

export function peekUnreadCount(user) {
  return validCount(peekRevalidatingResource(revalidatingKey(revalidatingIdentity(user), RESOURCE))?.value);
}

/** Starts or joins the unread-count request. Returns { promise, release }. */
export function requestUnreadCount(user) {
  const key = revalidatingKey(revalidatingIdentity(user), RESOURCE);
  if (key === null) {
    const controller = new AbortController();
    return {
      promise: getUnreadNotificationCount({ signal: controller.signal }).then(validCount),
      release: () => controller.abort(),
    };
  }
  const request = fetchRevalidatingResource(key, (signal) => getUnreadNotificationCount({ signal }));
  return { promise: request.promise.then(validCount), release: request.release };
}

/** Drops the saved count (and any in-flight request) after a confirmed change. */
export function invalidateUnreadCount(user) {
  invalidateRevalidatingResource(revalidatingIdentity(user), RESOURCE);
}
