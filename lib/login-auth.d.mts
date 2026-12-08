export type LoginEvaluation =
  | {kind: "authenticated"; token: string; maxAge: number}
  | {kind: "rejected" | "limited" | "unavailable"; reason: string};
export function evaluateLoginResponse(response: Response, adminId: string, verifyToken: (token: string) => Promise<boolean>): Promise<LoginEvaluation>;
