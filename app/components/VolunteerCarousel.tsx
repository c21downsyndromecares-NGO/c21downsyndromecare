"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type KeyboardEvent, type TouchEvent } from "react";
import type { VolunteerProfile } from "@/lib/public-content";

const isNear = (position: number, current: number, count: number) => position === current || position === (current + 1) % count || position === (current - 1 + count) % count;

export function VolunteerCarousel({ volunteers }: { volunteers: VolunteerProfile[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(true);
  const touchStart = useRef<number | null>(null);
  const count = volunteers.length;
  const current = Math.min(index, count - 1);
  const go = (next: number) => setIndex((next + count) % count);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (reducedMotion || paused || count < 2) return;
    const timer = window.setInterval(() => setIndex((value) => (value + 1) % count), 6000);
    return () => window.clearInterval(timer);
  }, [reducedMotion, paused, count]);

  if (!count) return <p className="empty-state">Our volunteers will be introduced here once their profiles are published with consent.</p>;

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "ArrowLeft") { event.preventDefault(); go(current - 1); }
    if (event.key === "ArrowRight") { event.preventDefault(); go(current + 1); }
  }
  function onTouchEnd(event: TouchEvent<HTMLElement>) {
    const start = touchStart.current;
    touchStart.current = null;
    if (start == null) return;
    const delta = event.changedTouches[0].clientX - start;
    if (Math.abs(delta) > 40) go(current + (delta < 0 ? 1 : -1));
  }

  return <section className="volunteer-carousel" role="group" aria-roledescription="carousel" aria-label="Our volunteers" tabIndex={0}
    onKeyDown={onKeyDown} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
    onTouchStart={(event) => { touchStart.current = event.touches[0].clientX; }} onTouchEnd={onTouchEnd}>
    <div className="volunteer-slides" aria-live={paused || reducedMotion ? "polite" : "off"}>
      {volunteers.map((volunteer, position) => <figure key={volunteer.id} className="volunteer-slide" role="group" aria-roledescription="slide" aria-label={`${position + 1} of ${count}`} hidden={position !== current}>
        <div className="volunteer-portrait">
          {/* Current and neighbouring slides load eagerly so swiping never shows an empty circle. */}
          <Image src={volunteer.image_url} alt={`Portrait of ${volunteer.name}`} width={320} height={320} sizes="(max-width: 457px) 70vw, 320px"
            loading={isNear(position, current, count) ? "eager" : "lazy"} fetchPriority={position === current ? "high" : "auto"} unoptimized />
        </div>
        <figcaption><strong>{volunteer.name}</strong><span>{volunteer.role}</span></figcaption>
      </figure>)}
    </div>
    {count > 1 && <div className="volunteer-controls">
      <button type="button" className="button button-outline" onClick={() => go(current - 1)} aria-label="Previous volunteer"><span aria-hidden="true">←</span></button>
      <div className="volunteer-dots">{volunteers.map((volunteer, position) => <button type="button" key={volunteer.id} aria-label={`Show ${volunteer.name}`} aria-current={position === current ? "true" : undefined} className={position === current ? "is-active" : undefined} onClick={() => setIndex(position)} />)}</div>
      <button type="button" className="button button-outline" onClick={() => go(current + 1)} aria-label="Next volunteer"><span aria-hidden="true">→</span></button>
    </div>}
  </section>;
}
