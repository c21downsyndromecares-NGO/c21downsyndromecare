import type { MetadataRoute } from "next";
import { createRobotsMetadata } from "@/lib/public-metadata";
import { getSiteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  return createRobotsMetadata(getSiteUrl());
}
