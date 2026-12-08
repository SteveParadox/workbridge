export function loginBucket(headers: Headers, env: Record<string,string|undefined>, secret: string): string;
export function parseReservation(value: unknown): {allowed:true;attempt:string}|{allowed:false;retryAfter:number};
export function parseLoginForm(body: string): {email:string;password:string}|null;
