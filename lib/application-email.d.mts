export type ApplicationEmailInput = {
  apiKey: string | undefined;
  from: string | undefined;
  to: string;
  submissionId: string | null;
  details: Record<string, string>;
  adminUrl: string;
};
export type ApplicationEmailResult = { status: "accepted" } | { status: "skipped" | "failed"; reason: string };
export function sendApplicationNotification(input: ApplicationEmailInput, fetcher?: typeof fetch): Promise<ApplicationEmailResult>;
