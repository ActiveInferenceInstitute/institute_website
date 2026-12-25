// ── Content Security Policy ───────────────────────────────────────────────────
// The single Content-Security-Policy string emitted into every page <head>.
// `frameSource` opens frames to one origin, for the video player only.
export function cspContent({ frameSource = "" } = {}) {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'none'",
    "object-src 'none'",
    ...(frameSource ? [`frame-src ${frameSource}`] : []),
    "base-uri 'self'",
    "form-action 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}
