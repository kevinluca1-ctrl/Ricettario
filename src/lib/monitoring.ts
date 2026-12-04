// Crash and performance reports from the phone (docs/ENGINEERING.md 4 E), without
// personal data. Off unless EXPO_PUBLIC_SENTRY_DSN is set at build time; a DSN only
// allows sending events to one Sentry project, it is not a secret key.
import * as Sentry from '@sentry/react-native';
import type { Breadcrumb, ErrorEvent } from '@sentry/react-native';

/**
 * Removes what could identify the user or reveal their recipes: user, request and
 * device names, free-text extras, and breadcrumb messages. Stack traces, tags and
 * the screen route stay so a crash can still be found.
 */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const { user: _user, request: _request, server_name: _server, extra: _extra, ...rest } = event;
  return {
    ...rest,
    breadcrumbs: rest.breadcrumbs?.flatMap((crumb) => {
      const kept = scrubBreadcrumb(crumb);
      return kept ? [kept] : [];
    }),
  };
}

/** Keeps navigation and HTTP status breadcrumbs, drops console output, strips texts. */
export function scrubBreadcrumb(crumb: Breadcrumb): Breadcrumb | null {
  if (crumb.category === 'console') return null;
  if (crumb.category === 'navigation') return crumb;
  const { message: _message, data: _data, ...rest } = crumb;
  return rest;
}

/** Starts Sentry when a DSN is configured. Returns whether it did. */
export function initMonitoring(dsn: string | undefined = process.env.EXPO_PUBLIC_SENTRY_DSN) {
  if (!dsn) return false;
  Sentry.init({
    dsn,
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    tracesSampleRate: 0.2,
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb,
  });
  return true;
}
