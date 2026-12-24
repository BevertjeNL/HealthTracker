// Pure Strava API constants and checks, without database access so tests can import them.

// Data endpoints only; OAuth lives on https://www.strava.com/oauth. Strava has announced a move to
// https://v3.api.strava.com in early 2027. Change it here once Strava confirms the date, not earlier.
export const STRAVA_API_BASE_URL = "https://www.strava.com/api/v3";

export class StravaHttpError extends Error {
  status: number;

  constructor(operation: string, status: number) {
    super(`Strava ${operation} failed with status ${status}`);
    this.name = "StravaHttpError";
    this.status = status;
  }
}

// Safe for server logs: only our own operation name and the HTTP status. Other errors (database,
// network) can carry row values or URLs in their message, so that message is never included.
export function stravaFailureLog(context: string, error: unknown): string {
  return error instanceof StravaHttpError
    ? `${context}: ${error.message}`
    : `${context}: failed without a Strava HTTP status`;
}

// The athlete can untick scopes on the consent screen. Without activity:read_all private runs are missed.
export function hasActivityReadAll(scope: string | null): boolean {
  return scope !== null && scope.split(/[\s,]+/).includes("activity:read_all");
}
