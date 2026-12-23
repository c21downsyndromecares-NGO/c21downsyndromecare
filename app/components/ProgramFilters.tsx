"use client";

import { useState } from "react";
import Link from "next/link";
import type { ProgramRecord } from "@/lib/public-content";
import { badge, cardGrid, cardIcon, contentCard, filterNote, filterRow, textLink } from "@/lib/page-classes";

export function ProgramFilters({ programs }: { programs: ProgramRecord[] }) {
  const [category, setCategory] = useState("All programs");
  const visible = category === "All programs" ? programs : programs.filter((program) => program.category === category);
  const categories = Array.from(new Set(programs.map((program) => program.category))).sort();
  return <>
    {programs.length > 0 && <div className={filterRow}><label htmlFor="program-category">Filter programmes</label><select id="program-category" value={category} onChange={(event) => setCategory(event.target.value)}><option>All programs</option>{categories.map((value) => <option key={value}>{value}</option>)}</select><span className={filterNote}>Availability is confirmed by the Chromosome 21 Down Syndrome Care Foundation team.</span></div>}
    {visible.length ? <div className={cardGrid}>{visible.map((program) => <article className={contentCard} key={program.slug}><span className={cardIcon} aria-hidden="true">✳</span><span className={badge}>{program.category}</span><h2>{program.title}</h2><p>{program.summary || program.description}</p><span className="availability">{program.availability.replaceAll("_", " ")}</span><Link className={textLink} href={`/programs/${program.slug}`}>View program <span aria-hidden="true">→</span></Link></article>)}</div> : <p className="empty-state">Programme information will appear here when published by Chromosome 21 Down Syndrome Care Foundation. Contact the foundation if you need current information.</p>}
  </>;
}
