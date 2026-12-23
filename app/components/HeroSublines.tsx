"use client";

import { useEffect, useState } from "react";
import { lead } from "@/lib/ui-classes";
import { hero } from "@/lib/layout-classes";

export function HeroSublines({ lines }: { lines: readonly string[] }) {
  const [index, setIndex] = useState(0);
  const [animate, setAnimate] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setAnimate(!media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!animate || lines.length < 2) return;
    const timer = window.setInterval(() => setIndex((value) => (value + 1) % lines.length), 4000);
    return () => window.clearInterval(timer);
  }, [animate, lines.length]);

  return <p className={`${lead} ${hero.subline}`} data-testid="hero-subline">{lines[index]}</p>;
}
