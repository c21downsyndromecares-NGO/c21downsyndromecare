"use client";

import { useActionState, useEffect, type FormEvent } from "react";
import { signInAdmin, type AdminAuthState } from "./actions";
import { handleInvalidForm } from "@/lib/form-feedback";
import { showSiteError } from "@/lib/site-error";
import { buttonClass } from "@/lib/button-classes";
import { formCard, formStatusError } from "@/lib/ui-classes";

export function AdminLoginForm() {
  const [state, action, pending] = useActionState<AdminAuthState, FormData>(signInAdmin, {});
  useEffect(() => {
    if (state.error) showSiteError({ title: "Sign-in failed", message: state.error, actionHint: "Check your email and password, then try again.", fieldId: "admin-email", key: "admin-login" });
  }, [state]);
  const validate = (event: FormEvent<HTMLFormElement>) => { if (!handleInvalidForm(event.currentTarget, "admin-login")) event.preventDefault(); };
  return <form className={`${formCard} admin-login-form`} action={action} onSubmit={validate} noValidate>
    <label htmlFor="admin-email">Email address</label><input id="admin-email" name="email" type="email" autoComplete="username" required />
    <label htmlFor="admin-password">Password</label><input id="admin-password" name="password" type="password" autoComplete="current-password" required />
    {state.error && <p className={formStatusError} >{state.error}</p>}
    <button type="submit" className={buttonClass("primary", { extra: "mt-4" })} disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
  </form>;
}
