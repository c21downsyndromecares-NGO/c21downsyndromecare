export function adminPasswordSignInError(error: { code?: string }): string {
  if (error.code === "invalid_credentials") return "The email or password is incorrect. Please try again.";
  return "Sign-in could not be completed. Please try again.";
}
