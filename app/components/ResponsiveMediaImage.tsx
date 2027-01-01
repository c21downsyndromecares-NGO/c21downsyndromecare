"use client";

import Image, { type ImageProps } from "next/image";

export type ResponsiveMedia = { id: string; widths: number[] };

export function ResponsiveMediaImage({ media, alt, ...props }: Omit<ImageProps, "src" | "loader" | "unoptimized"> & { media: ResponsiveMedia }) {
  const widths = [...media.widths].sort((a, b) => a - b);
  const path = (width: number) => `/api/media/${media.id}?width=${width}`;
  return <Image {...props} alt={alt} src={path(widths[widths.length - 1])}
    loader={({ width }) => path(widths.find((candidate) => candidate >= width) ?? widths[widths.length - 1])} />;
}
