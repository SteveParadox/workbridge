// Shared client/server checks for employer staffing details.
export function validStaffCount(value) {
  return typeof value === "string" && /^[1-9][0-9]{0,5}$/.test(value);
}
export function validStaffDate(value) {
  if (typeof value !== "string" || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) || value.startsWith("0000-")) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
}
