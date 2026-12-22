import type { MetadataRoute } from "next";
import { createRobotsMetadata } from "@/lib/public-metadata";

export default function robots(): MetadataRoute.Robots {
  return createRobotsMetadata(process.env.NEXT_PUBLIC_SITE_URL ?? "https://c21downsyndromcares.org");
}
