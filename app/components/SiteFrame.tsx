import type { ReactNode } from "react";
import { Footer } from "./Footer";
import { Navigation } from "./Navigation";

export function SiteFrame({ children }: { children: ReactNode }) {
  return <><Navigation />{children}<Footer /></>;
}
