// Shape returned by GET /health on the API.
// Shared so the frontend can call it later (status pages,
// uptime widgets) without inventing a second, drifting type.
export interface HealthStatus {
  // Always 'ok' when the API responds successfully. A failing API
  // simply doesn't respond, so there is no 'error' variant here.
  status: 'ok';
  // The service identity, useful if more services are added later.
  service: 'eventra-api';
  // ISO-8601 UTC timestamp of when the check was produced.
  timestamp: string;
}
