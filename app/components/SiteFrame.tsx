import type { ReactNode } from "react";
import { Footer } from "./Footer";
import { SettingsControls } from "./SettingsControls";
import { Navigation } from "./Navigation";

export function SiteFrame({ children }: { children: ReactNode }) {
  return <><a className="skip-link" href="#main-content">Skip to main content</a><Navigation /><div id="main-content" tabIndex={-1}>{children}</div><Footer />
    <SettingsControls
      tawkPropertyId={process.env.NEXT_PUBLIC_TAWK_PROPERTY_ID}
      tawkWidgetId={process.env.NEXT_PUBLIC_TAWK_WIDGET_ID}
    />
  </>;
}
