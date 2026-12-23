import type { ReactNode } from "react";
import { SettingsControls } from "@/components/SettingsControls";

// Gives every admin screen (including sign-in) the same theme, text-size and back-to-top controls as the public site.
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <>{children}<SettingsControls /></>;
}
