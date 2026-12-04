import {
  isClerkAPIResponseError,
  isClerkRuntimeError,
} from "@clerk/nextjs/errors";

/** A message for the visitor, and whether to point them to sign-up. */
export interface SignInError {
  message: string;
  showRegisterLink?: boolean;
}

/** Thrown when Clerk's script hasn't loaded in time (offline, or blocked by an extension). */
export class ClerkUnavailableError extends Error {
  constructor() {
    super("Clerk did not load in time");
    this.name = "ClerkUnavailableError";
  }
}

const GENERIC: SignInError = {
  message: "Something went wrong. Try again.",
};

/**
 * Shown when Clerk asks for a step this form doesn't offer (a password, a second
 * factor). The Clerk instance only uses email codes, so this means its settings changed.
 */
export const UNSUPPORTED_STEP: SignInError = {
  message:
    "This account needs a sign-in step this page doesn't support yet. Contact us so we can sort it out.",
};

/** Clerk error codes this form explains in its own words. */
const MESSAGES: Record<string, SignInError> = {
  form_identifier_not_found: {
    message: "No account uses that email or username.",
    showRegisterLink: true,
  },
  form_param_nil: { message: "Enter your email address or username." },
  form_code_incorrect: {
    message: "That code isn't right. Check the email and try again.",
  },
  verification_expired: {
    message: "That code has expired. Send a new one below.",
  },
  verification_failed: {
    message: "Too many wrong codes. Send a new one below.",
  },
};

/**
 * Turns any error from a sign-in call (returned as `{ error }` or thrown) into a
 * message for the visitor. Codes not listed above use Clerk's own explanation
 * (for example a locked account's unlock time).
 */
export const describeSignInError = (error: unknown): SignInError => {
  // Clerk's type guards throw on null, and Core 3 methods often return a null error
  if (!error) return GENERIC;
  if (error instanceof ClerkUnavailableError) {
    return {
      message:
        "Couldn't reach the sign-in service. Check your connection and try again.",
    };
  }
  // Clerk found no email-code option for this account
  if (isClerkRuntimeError(error) && error.code === "factor_not_found") {
    return UNSUPPORTED_STEP;
  }
  if (!isClerkAPIResponseError(error)) return GENERIC;
  const first = error.errors[0];
  if (error.status === 429 || first?.code === "too_many_requests") {
    return { message: "Too many attempts. Wait a minute and try again." };
  }
  const known = first && MESSAGES[first.code];
  if (known) return known;
  return { message: first?.longMessage || first?.message || GENERIC.message };
};

/**
 * The session to switch to when Clerk says this browser is already signed in
 * (for example from another tab), or undefined if that isn't the error.
 */
export const existingSessionId = (
  error: unknown,
  lastActiveSessionId: string | null | undefined,
): string | undefined => {
  if (!error || !isClerkAPIResponseError(error)) return undefined;
  for (const e of error.errors) {
    // Clerk types `meta` loosely on this error class; sessionId is a string id
    const meta = e.meta as { sessionId?: string } | undefined;
    if (e.code === "identifier_already_signed_in" && meta?.sessionId) {
      return meta.sessionId;
    }
    if (e.code === "session_exists" && lastActiveSessionId) {
      return lastActiveSessionId;
    }
  }
  return undefined;
};
