"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type TouchEvent } from "react";
import type { VolunteerProfile } from "@/lib/public-content";
import { buttonClass } from "@/lib/button-classes";
import { ResponsiveMediaImage } from "./ResponsiveMediaImage";

// More dots than this cannot share one row with the arrows on a 360px screen.
const MAX_DOTS = 7;

function subscribeResize(callback: () => void) {
  window.addEventListener("resize", callback);
  return () => window.removeEventListener("resize", callback);
}

function getVisibleCount() {
  if (typeof window === "undefined") return 1;
  const width = window.innerWidth;
  if (width >= 1200) return 4;
  if (width >= 900) return 3;
  if (width >= 640) return 2;
  return 1;
}

export function VolunteerCarousel({ volunteers }: { volunteers: VolunteerProfile[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(true);
  const touchStart = useRef<number | null>(null);
  const count = volunteers.length;
  const visibleCount = Math.min(
    useSyncExternalStore(subscribeResize, getVisibleCount, () => 1),
    Math.max(count, 1)
  );
  const maxStart = Math.max(count - visibleCount, 0);
  const current = Math.min(index, maxStart);

  const go = (next: number) => {
    if (maxStart === 0) return;
    if (next > maxStart) setIndex(0);
    else if (next < 0) setIndex(maxStart);
    else setIndex(next);
  };

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (reducedMotion || paused || maxStart < 1) return;
    const timer = window.setInterval(
      () => setIndex((value) => (value >= maxStart ? 0 : value + 1)),
      6000
    );
    return () => window.clearInterval(timer);
  }, [reducedMotion, paused, maxStart]);

  if (!count) return null;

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

  const visibleVolunteers = Array.from({ length: visibleCount }, (_, offset) => {
    const position = current + offset;
    return { volunteer: volunteers[position], position };
  });

  const totalStops = maxStart + 1;

  return (
    <section
      className="mx-auto w-full text-center focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-(--focus)"
      role="group"
      aria-roledescription="carousel"
      aria-label="Our volunteers"
      tabIndex={0}
      onKeyDown={onKeyDown}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={(event) => { touchStart.current = event.touches[0].clientX; }}
      onTouchEnd={onTouchEnd}
    >
      <div
        className="grid w-full gap-6 sm:gap-8"
        style={{ gridTemplateColumns: `repeat(${visibleCount}, minmax(0, 1fr))` }}
        aria-live={paused || reducedMotion ? "polite" : "off"}
      >
        {visibleVolunteers.map(({ volunteer, position }, slotIndex) => (
          <div
            key={volunteer.id}
            role="group"
            aria-roledescription="slide"
            aria-label={`${position + 1} of ${count}`}
          >
            <figure className="m-0 flex flex-col items-center">
              <div className="aspect-square w-[min(260px,70vw)] overflow-hidden rounded-full border-4 border-(--c21-blue) bg-[linear-gradient(110deg,color-mix(in_srgb,var(--c21-blue)_14%,var(--surface))_30%,color-mix(in_srgb,var(--c21-blue)_6%,var(--surface))_50%,color-mix(in_srgb,var(--c21-blue)_14%,var(--surface))_70%)] bg-size-[200%_100%] animate-shimmer motion-reduce:animate-none">
                {volunteer.responsive
                  ? <ResponsiveMediaImage media={volunteer.responsive} className="block size-full object-cover object-top" alt={`Portrait of ${volunteer.name}`} width={260} height={260} sizes="(max-width: 371px) 70vw, 260px" loading={slotIndex < visibleCount ? "eager" : "lazy"} fetchPriority={slotIndex === 0 ? "high" : "auto"} />
                  : <Image className="block size-full object-cover object-top" src={volunteer.image_url} alt={`Portrait of ${volunteer.name}`} width={260} height={260} sizes="(max-width: 371px) 70vw, 260px" loading={slotIndex < visibleCount ? "eager" : "lazy"} fetchPriority={slotIndex === 0 ? "high" : "auto"} unoptimized />}
              </div>
              <figcaption className="mt-3 grid gap-0.5">
                <strong>{volunteer.name}</strong>
                <span className="text-(--muted)">{volunteer.role}</span>
              </figcaption>
            </figure>
          </div>
        ))}
      </div>

      {totalStops > 1 && (
        <div className="mt-6 flex items-center justify-center gap-3.5">
          <button
            type="button"
            className={buttonClass("outline", { extra: "min-h-11! min-w-11 px-3.5!" })}
            onClick={() => go(current - 1)}
            aria-label="Previous volunteer"
          >
            <span aria-hidden="true">←</span>
          </button>
          {totalStops > MAX_DOTS ? <p className="m-0 min-w-16 tabular-nums">{current + 1} of {totalStops}</p> : (
            <div className="flex min-w-0 flex-nowrap justify-center gap-1">
              {Array.from({ length: totalStops }, (_, stop) => (
                <button
                  type="button"
                  key={stop}
                  aria-label={`Show slide ${stop + 1} of ${totalStops}`}
                  aria-current={stop === current ? "true" : undefined}
                  className={`relative h-11 w-6 min-w-0 shrink cursor-pointer border-0 bg-transparent before:absolute before:top-1/2 before:left-1/2 before:size-3 before:-translate-x-1/2 before:-translate-y-1/2 before:rounded-full before:border-2 before:border-(--c21-blue) before:content-[''] ${
                    stop === current ? "before:bg-(--c21-blue)" : "before:bg-transparent"
                  }`}
                  onClick={() => setIndex(stop)}
                />
              ))}
            </div>
          )}
          <button
            type="button"
            className={buttonClass("outline", { extra: "min-h-11! min-w-11 px-3.5!" })}
            onClick={() => go(current + 1)}
            aria-label="Next volunteer"
          >
            <span aria-hidden="true">→</span>
          </button>
        </div>
      )}
    </section>
  );
}
