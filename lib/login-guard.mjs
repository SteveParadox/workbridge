import { createHmac } from "node:crypto";
import { isIP } from "node:net";

export function loginBucket(headers, env, secret) {
  // Vercel provides this header at its edge. Never trust arbitrary XFF,
  // X-Real-IP, email, cookies or browser-provided identifiers.
  const raw = env.VERCEL === "1" ? headers.get("x-vercel-forwarded-for")?.trim() : undefined;
  let client = "unknown";
  if (raw && isIP(raw) === 4) client = raw;
  else if (raw && isIP(raw) === 6 && !raw.includes("%")) {
    // Canonicalize IPv6 and group /64 prefixes to resist address rotation.
    const ip = new URL("http://[" + raw + "]").hostname.slice(1,-1);
    const [left,right] = ip.split("::");
    const a = left ? left.split(":") : [];
    const b = right ? right.split(":") : [];
    const words = right === undefined ? a : [...a,...Array(8-a.length-b.length).fill("0"),...b];
    const nums = words.map(word => parseInt(word,16));
    // Treat IPv4-mapped IPv6 as its corresponding IPv4 address.
    client = nums.slice(0,5).every(n=>n===0) && nums[5]===65535
      ? [nums[6]>>8,nums[6]&255,nums[7]>>8,nums[7]&255].join(".")
      : nums.slice(0,4).map(n=>n.toString(16)).join(":") + "::/64";
  }
  return createHmac("sha256",secret).update("workbridge-admin-login:v1:" + client).digest("hex");
}

export function parseReservation(value) {
  if (value?.allowed === true && typeof value.attempt === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.attempt))
    return { allowed: true, attempt: value.attempt };
  if (value?.allowed === false && Number.isInteger(value.retry_after) && value.retry_after >= 1 && value.retry_after <= 900)
    return { allowed: false, retryAfter: value.retry_after };
  throw new Error("Login protection unavailable");
}
