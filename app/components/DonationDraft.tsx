"use client";

import { useEffect } from "react";

export const donationDraftKey = "c21-donation-draft";

// Clears the saved (non-sensitive) form draft once a donation is confirmed.
export function ClearDonationDraft() {
  useEffect(() => { try { window.sessionStorage.removeItem(donationDraftKey); } catch { /* storage unavailable */ } }, []);
  return null;
}
