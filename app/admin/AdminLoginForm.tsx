"use client";

import { useActionState } from "react";
import { signInAdmin, type AdminAuthState } from "./actions";
import { buttonClass } from "@/lib/button-classes";
import { formCard, formStatusError } from "@/lib/ui-classes";

export function AdminLoginForm() {
  const [state, action, pending] = useActionState<AdminAuthState, FormData>(signInAdmin, {});
  return <form className={`${formCard} admin-login-form`} action={action}>
    <label htmlFor="admin-email">Email address</label><input id="admin-email" name="email" type="email" autoComplete="username" required />
    <label htmlFor="admin-password">Password</label><input id="admin-password" name="password" type="password" autoComplete="current-password" required />
    {state.error && <p className={formStatusError} role="alert">{state.error}</p>}
    <button type="submit" className={buttonClass("primary", { extra: "mt-4" })} disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
  </form>;
}
