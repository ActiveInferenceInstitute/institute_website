// Only a whole, underscore-delimited token is suspect. Keep source identifiers
// and prose containing a repository name, URL, placeholder or emphasis intact.
const identifier = /^[\p{L}\p{M}\p{N}]+(?:_+[\p{L}\p{M}\p{N}]+)+$/u;

export function isIdentifierTranslation(source, value) {
  return typeof value === "string" && value.includes("_") &&
    identifier.test(value.trim()) && !identifier.test(source.trim());
}
