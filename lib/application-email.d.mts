export type ApplicationEmailInput = {
  apiKey: string | undefined;
  from: string | undefined;
  to: string;
  submissionId: string | null;
  details: Record<string, string>;
  adminUrl: string;
};
export type ApplicationEmailResult = { status: "accepted"; providerId: string } | { status: "skipped"; reason: string } | { status: "failed"; reason: string; retryable: boolean; retryAfter: number };
export function notificationConfigured(apiKey: string | undefined, from: string | undefined, to: string): boolean;
export function sendApplicationNotification(input: ApplicationEmailInput, fetcher?: typeof fetch): Promise<ApplicationEmailResult>;

export function sendStaffNotification(input: ApplicationEmailInput, fetcher?: typeof fetch): Promise<ApplicationEmailResult>;
