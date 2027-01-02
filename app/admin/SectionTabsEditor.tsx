"use client";

import { useState, type ReactNode } from "react";
import { buttonClass } from "@/lib/button-classes";

export type SectionTab = {
  key: string;
  label: string;
  status: "Original text" | "Unpublished changes" | "Live";
};

export function SectionTabsEditor({ tabs, cards }: { tabs: SectionTab[]; cards: Record<string, ReactNode> }) {
  const [selected, setSelected] = useState(tabs[0]?.key ?? "");
  const tab = tabs.find((item) => item.key === selected) ?? tabs[0];
  if (!tab) return null;

  return <div data-cms-editor>
    <nav aria-label="Parts of this page" className="my-4 flex flex-wrap gap-2 border-b border-(--line) pb-3">
      {tabs.map((item) => <button
        type="button"
        key={item.key}
        className={buttonClass(item.key === tab.key ? "primary" : "outline", { small: true, extra: "inline-flex min-h-11 items-center gap-2" })}
        aria-pressed={item.key === tab.key}
        onClick={() => setSelected(item.key)}
      >
        <span>{item.label}</span>
        <span className="rounded-full bg-(--surface-soft) px-2 py-0.5 text-[.72rem]">{item.status}</span>
      </button>)}
    </nav>
    <details open className="rounded-[10px]" key={tab.key}>
      <summary className="sr-only">{tab.label}</summary>
      {cards[tab.key]}
    </details>
  </div>;
}
