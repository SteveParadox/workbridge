import { parseJobRequirements } from "@/lib/job-requirements.mjs";

export function JobRequirements({ text, preview = false }: { text: string; preview?: boolean }) {
  const items = parseJobRequirements(text);
  if (!items.length) return null;
  const Heading = preview ? "h3" : "h2";
  return <section className={preview ? "mt-6" : "mt-8"}>
    <Heading className={preview ? "font-bold text-navy" : "text-xl font-black text-navy"}>Requirements</Heading>
    <ul className={(preview ? "mt-2" : "mt-4") + " list-disc space-y-2 pl-5 text-sm leading-7 text-ink marker:text-navy"}>
      {items.map((item, index) => <li key={index} className="pl-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{item}</li>)}
    </ul>
  </section>;
}
