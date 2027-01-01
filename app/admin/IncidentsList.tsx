import { dismissCodebaseError } from "./error-actions";

export type Incident = { id: string; route: string; message: string; source: string; occurrence_count: number; last_seen_at: string };

export function IncidentsList({ incidents }: { incidents: Incident[] }) {
  if (!incidents.length) return <p className="mt-3 text-sm text-(--muted)">No unresolved codebase incidents.</p>;
  return <div className="mt-3 space-y-3">
    {incidents.map((incident) => <article key={incident.id} className="rounded-xl border border-(--line) bg-(--surface) p-4">
      <div className="flex flex-col gap-3 min-[700px]:flex-row min-[700px]:items-start min-[700px]:justify-between">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <strong>{incident.route}</strong>
          <p className="mt-1 text-sm text-(--muted)">{incident.message}</p>
          <p className="mt-2 mb-0 text-xs text-(--muted)">{incident.source} · {incident.occurrence_count} occurrence(s) · last seen {new Date(incident.last_seen_at).toLocaleString("en-GB", { timeZone: "UTC" })} UTC</p>
        </div>
        <form action={dismissCodebaseError}>
          <input type="hidden" name="id" value={incident.id} />
          <button type="submit" className="min-h-11 min-w-11 cursor-pointer rounded-md border border-(--line) px-4 text-sm font-bold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--focus)">Dismiss</button>
        </form>
      </div>
    </article>)}
  </div>;
}
