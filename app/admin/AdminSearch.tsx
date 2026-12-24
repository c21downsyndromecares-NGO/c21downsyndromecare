import Link from "next/link";
import { buttonClass } from "@/lib/button-classes";
import { adminSearch } from "@/lib/admin-classes";

export function AdminSearch({ moduleId, title, query }: { moduleId: string; title: string; query?: string }) {
  return <form className={adminSearch} action={`/admin/${moduleId}`} role="search">
    <label htmlFor="admin-search">Search {title.toLowerCase()}</label>
    <input id="admin-search" name="q" type="search" maxLength={80} defaultValue={query ?? ""} />
    <button className={buttonClass("outline")} type="submit">Search</button>
    {query && <Link href={`/admin/${moduleId}`}>Clear</Link>}
  </form>;
}
