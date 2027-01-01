import Link from "next/link";
import type { SearchResult } from "@/lib/search";

function Highlight({ text, query }: { text: string; query: string }) {
  const index = text.toLocaleLowerCase().indexOf(query.toLocaleLowerCase());
  if (!query || index < 0) return text;
  return <>{text.slice(0, index)}<mark className="rounded-sm bg-(--gold-tint) text-(--ink)">{text.slice(index, index + query.length)}</mark>{text.slice(index + query.length)}</>;
}

export function SearchResultLink({ result, query, onNavigate }: { result: SearchResult; query: string; onNavigate?: () => void }) {
  return <Link href={result.href} onClick={onNavigate} className="block min-h-11 rounded-xl border border-(--line) bg-(--surface) p-4 text-(--ink) no-underline [overflow-wrap:anywhere] hover:bg-(--surface-soft) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--focus)">
    <span className="mb-3 inline-block rounded-full bg-(--blue-soft) px-[9px] py-1 text-[.76rem] font-bold text-(--ink)">{result.category}</span>
    <span className="mb-1 block text-lg font-bold"><Highlight text={result.title} query={query} /></span>
    {result.excerpt && <span className="block text-sm text-(--muted)"><Highlight text={result.excerpt} query={query} /></span>}
  </Link>;
}
