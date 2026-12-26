"use client";

import { useEffect } from "react";

export function AdminFormErrorHandler({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const handleSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement;

      form.addEventListener(
        "formdata",
        async (formDataEvent: FormDataEvent) => {
          try {
            const formData = formDataEvent.formData;
            const action = form.action;

            if (!action) return;

            const response = await fetch(action, {
              method: "POST",
              body: formData,
            });

            if (response.status === 409 || (response.ok && response.headers.get("content-type")?.includes("application/x-server-action"))) {
              window.location.reload();
            }
          } catch (err) {
            console.error("Form submission error:", err);
          }
        },
        { once: true }
      );
    };

    document.addEventListener("submit", handleSubmit as EventListener, true);
    return () => document.removeEventListener("submit", handleSubmit as EventListener, true);
  }, []);

  return <>{children}</>;
}
