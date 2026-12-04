import { ClerkAPIResponseError, ClerkRuntimeError } from "@clerk/nextjs/errors";

import {
  ClerkUnavailableError,
  UNSUPPORTED_STEP,
  describeSignInError,
  existingSessionId,
} from "@/app/(auth)/login/[[...index]]/signInErrors";

/** A Clerk Frontend API error, parsed the way clerk-js parses one. */
const apiError = (
  errors: Array<{
    code: string;
    message?: string;
    long_message?: string;
    meta?: { session_id?: string };
  }>,
  status = 422,
) =>
  new ClerkAPIResponseError("Clerk API error", {
    data: errors.map((e) => ({ message: "", ...e })),
    status,
  });

describe("describeSignInError", () => {
  it.each([
    ["form_param_nil", "Enter your email address or username."],
    [
      "form_code_incorrect",
      "That code isn't right. Check the email and try again.",
    ],
    ["verification_expired", "That code has expired. Send a new one below."],
    ["verification_failed", "Too many wrong codes. Send a new one below."],
  ])("explains %s in the game's own words", (code, message) => {
    expect(
      describeSignInError(apiError([{ code, long_message: "Clerk text" }])),
    ).toEqual({ message });
  });

  it("points an unknown account to sign-up", () => {
    expect(
      describeSignInError(apiError([{ code: "form_identifier_not_found" }])),
    ).toEqual({
      message: "No account uses that email or username.",
      showRegisterLink: true,
    });
  });

  it("asks the visitor to wait when rate limited, whatever the code", () => {
    expect(
      describeSignInError(apiError([{ code: "form_code_incorrect" }], 429)),
    ).toEqual({ message: "Too many attempts. Wait a minute and try again." });
    expect(
      describeSignInError(apiError([{ code: "too_many_requests" }], 400)),
    ).toEqual({ message: "Too many attempts. Wait a minute and try again." });
  });

  it("uses Clerk's long message for codes it doesn't know", () => {
    expect(
      describeSignInError(
        apiError([
          {
            code: "user_locked",
            message: "Account locked",
            long_message: "Your account is locked. Try again in 30 minutes.",
          },
        ]),
      ),
    ).toEqual({ message: "Your account is locked. Try again in 30 minutes." });
  });

  it("falls back to Clerk's short message, then a generic one", () => {
    expect(
      describeSignInError(apiError([{ code: "x", message: "Short text" }])),
    ).toEqual({ message: "Short text" });
    expect(describeSignInError(apiError([{ code: "x" }]))).toEqual({
      message: "Something went wrong. Try again.",
    });
    expect(describeSignInError(apiError([]))).toEqual({
      message: "Something went wrong. Try again.",
    });
  });

  it("gives a generic message for errors that don't come from Clerk", () => {
    expect(describeSignInError(new Error("boom"))).toEqual({
      message: "Something went wrong. Try again.",
    });
    expect(describeSignInError("nope")).toEqual({
      message: "Something went wrong. Try again.",
    });
  });

  it("explains that Clerk could not be reached", () => {
    expect(describeSignInError(new ClerkUnavailableError())).toEqual({
      message:
        "Couldn't reach the sign-in service. Check your connection and try again.",
    });
  });

  it("treats an account with no email-code option as an unsupported step", () => {
    expect(
      describeSignInError(
        new ClerkRuntimeError("No email code factor", {
          code: "factor_not_found",
        }),
      ),
    ).toBe(UNSUPPORTED_STEP);
    expect(
      describeSignInError(
        new ClerkRuntimeError("Other", { code: "something_else" }),
      ),
    ).toEqual({ message: "Something went wrong. Try again." });
  });

  it("copes with the null error Clerk returns on success", () => {
    expect(describeSignInError(null)).toEqual({
      message: "Something went wrong. Try again.",
    });
    expect(describeSignInError(undefined)).toEqual({
      message: "Something went wrong. Try again.",
    });
  });

  it("has a message for sign-in steps the form doesn't offer", () => {
    expect(UNSUPPORTED_STEP.message).toMatch(/doesn't support/);
  });
});

describe("existingSessionId", () => {
  it("returns the session Clerk names for an identifier that's already signed in", () => {
    const error = apiError([
      {
        code: "identifier_already_signed_in",
        meta: { session_id: "sess_other" },
      },
    ]);
    expect(existingSessionId(error, "sess_last")).toBe("sess_other");
  });

  it("returns the last active session when a session already exists", () => {
    expect(
      existingSessionId(apiError([{ code: "session_exists" }]), "sess_last"),
    ).toBe("sess_last");
  });

  it("returns undefined when there is no session to switch to", () => {
    expect(
      existingSessionId(apiError([{ code: "session_exists" }]), null),
    ).toBeUndefined();
    expect(
      existingSessionId(
        apiError([{ code: "identifier_already_signed_in" }]),
        undefined,
      ),
    ).toBeUndefined();
    expect(
      existingSessionId(
        apiError([{ code: "form_code_incorrect" }]),
        "sess_last",
      ),
    ).toBeUndefined();
    expect(existingSessionId(new Error("boom"), "sess_last")).toBeUndefined();
    expect(existingSessionId(null, "sess_last")).toBeUndefined();
  });
});
