// Each manually entered line is one requirement. Only remove common
// leading list markers; never split sentences or interpret input as HTML.
export function parseJobRequirements(text) {
  return text.split(/\r\n|\n|\r/)
    .map(line => line.trim().replace(/^(?:[-*+]\s+|[•◦▪●‣]\s*|\d{1,3}[.)]\s+)/, "").trim())
    .filter(Boolean);
}
