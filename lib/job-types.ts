export const jobTypes = ["Full-time", "Part-time", "Contract", "Temporary", "Internship"] as const;
export const jobStates = ["draft", "published", "closed"] as const;
export type JobState = (typeof jobStates)[number];
export type JobType = (typeof jobTypes)[number];
export type JobInput = {
  title: string; employer: string; location: string; employment_type: JobType;
  salary: string; description: string; requirements: string; deadline: string;
};
export type Job = Omit<JobInput, "deadline"> & {
  id: string; status: JobState; deadline: string | null; created_at: string;
  published_at: string | null; version: number;
};
export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function lagosToday() {
  return new Date(Date.now() + 3600000).toISOString().slice(0, 10);
}
export function isExpired(deadline: string | null) {
  return !!deadline && deadline < lagosToday();
}
export function jobPath(id: string) {
  return "/jobs/" + id;
}
