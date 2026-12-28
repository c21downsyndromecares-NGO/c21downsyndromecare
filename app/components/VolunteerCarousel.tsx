"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type KeyboardEvent, type TouchEvent } from "react";
import type { VolunteerProfile } from "@/lib/public-content";
import { buttonClass } from "@/lib/button-classes";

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

  return <>
    {/* Mobile-only interactive carousel (< 768px) */}
    <section className="mx-auto max-w-105 text-center focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-(--focus) md:hidden" role="group" aria-roledescription="carousel" aria-label="Our volunteers" tabIndex={0}
      onKeyDown={onKeyDown} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
      onTouchStart={(event) => { touchStart.current = event.touches[0].clientX; }} onTouchEnd={onTouchEnd}>
      <div aria-live={paused || reducedMotion ? "polite" : "off"}>
        {volunteers.map((volunteer, position) => <figure key={volunteer.id} className="m-0 flex flex-col items-center" role="group" aria-roledescription="slide" aria-label={`${position + 1} of ${count}`} hidden={position !== current}>
          <div className="aspect-square w-[min(320px,70vw)] overflow-hidden rounded-full border-4 border-(--c21-blue) bg-[linear-gradient(110deg,color-mix(in_srgb,var(--c21-blue)_14%,var(--surface))_30%,color-mix(in_srgb,var(--c21-blue)_6%,var(--surface))_50%,color-mix(in_srgb,var(--c21-blue)_14%,var(--surface))_70%)] bg-size-[200%_100%] animate-shimmer motion-reduce:animate-none">
            {/* Current and neighbouring slides load eagerly so swiping never shows an empty circle. */}
            <Image className="block size-full object-cover object-[50%_20%]" src={volunteer.image_url} alt={`Portrait of ${volunteer.name}`} width={320} height={320} sizes="(max-width: 457px) 70vw, 320px"
              loading={isNear(position, current, count) ? "eager" : "lazy"} fetchPriority={position === current ? "high" : "auto"} unoptimized />
          </div>
          <figcaption className="mt-3 grid gap-0.5"><strong>{volunteer.name}</strong><span className="text-(--muted)">{volunteer.role}</span></figcaption>
        </figure>)}
      </div>
      {count > 1 && <div className="mt-4 flex items-center justify-center gap-3.5">
        <button type="button" className={buttonClass("outline", { extra: "min-h-11! min-w-11 px-3.5!" })} onClick={() => go(current - 1)} aria-label="Previous volunteer"><span aria-hidden="true">←</span></button>
        <div className="flex gap-1">{volunteers.map((volunteer, position) => <button type="button" key={volunteer.id} aria-label={`Show ${volunteer.name}`} aria-current={position === current ? "true" : undefined} className={`relative h-11 w-6 cursor-pointer border-0 bg-transparent before:absolute before:top-1/2 before:left-1/2 before:size-3 before:-translate-x-1/2 before:-translate-y-1/2 before:rounded-full before:border-2 before:border-(--c21-blue) before:content-[''] ${position === current ? "before:bg-(--c21-blue)" : "before:bg-transparent"}`} onClick={() => setIndex(position)} />)}</div>
        <button type="button" className={buttonClass("outline", { extra: "min-h-11! min-w-11 px-3.5!" })} onClick={() => go(current + 1)} aria-label="Next volunteer"><span aria-hidden="true">→</span></button>
      </div>}
    </section>

    {/* Desktop full-width responsive grid (>= 768px) */}
    <div className="hidden w-full grid-cols-2 gap-8 text-center md:grid lg:grid-cols-3 xl:grid-cols-4" aria-label="Our volunteers">
      {volunteers.map((volunteer) => (
        <figure key={volunteer.id} className="m-0 flex flex-col items-center">
          <div className="aspect-square w-full max-w-60 overflow-hidden rounded-full border-4 border-(--c21-blue) bg-[linear-gradient(110deg,color-mix(in_srgb,var(--c21-blue)_14%,var(--surface))_30%,color-mix(in_srgb,var(--c21-blue)_6%,var(--surface))_50%,color-mix(in_srgb,var(--c21-blue)_14%,var(--surface))_70%)] bg-size-[200%_100%] animate-shimmer motion-reduce:animate-none">
            <Image
              className="block size-full object-cover object-[50%_20%]"
              src={volunteer.image_url}
              alt={`Portrait of ${volunteer.name}`}
              width={240}
              height={240}
              sizes="(min-width: 1280px) 240px, (min-width: 1024px) 30vw, 45vw"
              loading="lazy"
              unoptimized
            />
          </div>
          <figcaption className="mt-3 grid gap-0.5">
            <strong>{volunteer.name}</strong>
            <span className="text-(--muted)">{volunteer.role}</span>
          </figcaption>
        </figure>
      ))}
    </div>
  </>;
}
