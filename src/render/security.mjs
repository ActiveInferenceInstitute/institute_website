// ── Content Security Policy ───────────────────────────────────────────────────
// The single Content-Security-Policy string emitted into every page <head>.
// `frameSource` opens frames to one origin, for the video player only.
// `adMeasurement` opens the hosts that Google documents for a conversion tag. It is
// true on the English learning page only, and only while ad-measurement.json holds the IDs.
const TAG_HOST = "https://www.googletagmanager.com";
const TAG_SCRIPTS = `${TAG_HOST} https://www.googleadservices.com https://www.google.com`;
const TAG_REQUESTS = `${TAG_SCRIPTS} https://googleads.g.doubleclick.net https://pagead2.googlesyndication.com`;
// Google Ads lists this endpoint for connections only, never scripts or images.
const TAG_CONNECTIONS = `${TAG_REQUESTS} https://ad.doubleclick.net`;

export function cspContent({ frameSource = "", adMeasurement = false } = {}) {
  if (adMeasurement) frameSource = TAG_HOST;
  return [
    "default-src 'self'",
    `script-src 'self'${adMeasurement ? ` ${TAG_SCRIPTS}` : ""}`,
    "style-src 'self'",
    `img-src 'self' data:${adMeasurement ? ` ${TAG_REQUESTS}` : ""}`,
    "font-src 'self'",
    `connect-src ${adMeasurement ? TAG_CONNECTIONS : "'none'"}`,
    "object-src 'none'",
    ...(frameSource ? [`frame-src ${frameSource}`] : []),
    "base-uri 'self'",
    "form-action 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}
