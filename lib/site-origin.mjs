const productionOrigins = [
  "https://workbridgeconsultingng.com",
  "https://www.workbridgeconsultingng.com"
];

function parseOrigin(value) {
  if (typeof value !== "string" || !value) return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
        url.pathname !== "/" || url.search || url.hash) return null;
    return url.origin;
  } catch { return null; }
}

export function permitsOrigin(origin, requestUrl, configuredOrigin, fallbackOrigin, production) {
  const expected = parseOrigin(configuredOrigin === undefined ? fallbackOrigin : configuredOrigin.trim());
  // Browser Origin is serialized without a path or trailing slash.
  if (!expected || (production && !expected.startsWith("https://")) ||
      !origin || parseOrigin(origin) !== origin) return false;
  if (origin === expected) return true;
  if (productionOrigins.includes(expected) && productionOrigins.includes(origin)) return true;
  if (!production) {
    try {
      const target = new URL(requestUrl);
      return ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname) && origin === target.origin;
    } catch { return false; }
  }
  return false;
}
