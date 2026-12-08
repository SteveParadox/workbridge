import { NextResponse } from "next/server";
import { adminSession, sameOrigin } from "@/lib/admin-store";
import { readBounded } from "@/lib/request-body";
import { uuidPattern } from "@/lib/job-types";
import { processApplicationEmail } from "@/lib/application-email-store";
export const runtime = "nodejs";
export const maxDuration = 30;
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new NextResponse(null,{status:403});
  const redirect = (result: string) => new NextResponse(null,{status:303,headers:{Location:"/admin?kind=application&result="+result,"Cache-Control":"private, no-store"}});
  try {
    if (!(await adminSession())) return redirect("expired");
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/x-www-form-urlencoded") return redirect("email-error");
    const data=new URLSearchParams(new TextDecoder("utf-8",{fatal:true}).decode(await readBounded(request,1024)));
    const id=data.get("id");
    // Count every entry, including duplicate keys, without iterable spread (ES5 target).
    let entries = 0;
    data.forEach(() => { entries += 1; });
    if (entries !== 1 || !id || !uuidPattern.test(id)) return redirect("email-error");
    const state=await processApplicationEmail(id.toLowerCase());
    return redirect("email-"+state);
  } catch { return redirect("email-error"); }
}
