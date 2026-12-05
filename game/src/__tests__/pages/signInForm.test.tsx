import type { Mock } from "vitest";
import React from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { ClerkAPIResponseError, ClerkRuntimeError } from "@clerk/nextjs/errors";

import SignInForm, {
  CLERK_TIMEOUT_MS,
  RESEND_COOLDOWN_SECONDS,
} from "@/app/(auth)/login/[[...index]]/SignInForm";
import { UNSUPPORTED_STEP } from "@/app/(auth)/login/[[...index]]/signInErrors";

const mockUseSignIn = vi.fn();
const mockUseAuth = vi.fn();
const mockUseClerk = vi.fn();
vi.mock("@clerk/nextjs", () => ({
  useSignIn: () => mockUseSignIn(),
  useAuth: () => mockUseAuth(),
  useClerk: () => mockUseClerk(),
}));

/** A Clerk Frontend API error, parsed the way clerk-js parses one. */
const apiError = (
  code: string,
  { status = 422, sessionId }: { status?: number; sessionId?: string } = {},
) =>
  new ClerkAPIResponseError("Clerk API error", {
    data: [
      {
        code,
        message: `${code} message`,
        long_message: `${code} long message`,
        meta: sessionId ? { session_id: sessionId } : {},
      },
    ],
    status,
  });

const EMAIL_FACTOR = {
  strategy: "email_code",
  emailAddressId: "idn_1",
  safeIdentifier: "c***@example.com",
};

const ok: { error: Error | null } = { error: null };

/**
 * A stand-in for Clerk's Core 3 `SignInFuture`: methods resolve to `{ error }`,
 * and `status` / `supportedFirstFactors` change as the flow progresses.
 */
const makeSignIn = (factors: unknown[] = [EMAIL_FACTOR]) => {
  const signIn = {
    status: "needs_identifier",
    supportedFirstFactors: [] as unknown[],
    create: vi.fn(async () => {
      signIn.status = "needs_first_factor";
      signIn.supportedFirstFactors = factors;
      return ok;
    }),
    emailCode: {
      sendCode: vi.fn(async () => ok),
      verifyCode: vi.fn(async () => {
        signIn.status = "complete";
        return ok;
      }),
    },
    finalize: vi.fn(async () => ok),
    reset: vi.fn(async () => ok),
  };
  return signIn;
};

let signIn: ReturnType<typeof makeSignIn>;
let setActive: Mock;

const clerkLoaded = () => mockUseAuth.mockReturnValue({ isLoaded: true });
const clerkLoading = () => mockUseAuth.mockReturnValue({ isLoaded: false });

/** Matches an element whose whole text is `text`, even if split across tags. */
const wholeText = (text: string) => (_: string, el: Element | null) =>
  !!el &&
  el.textContent === text &&
  Array.from(el.children).every((child) => child.textContent !== text);

const identifierInput = () => screen.getByLabelText("Email or username");
const codeInput = () => screen.getByLabelText("Code");

const submitIdentifier = (value: string) => {
  fireEvent.change(identifierInput(), { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
};

const submitCode = (value: string) => {
  fireEvent.change(codeInput(), { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
};

const reachCodeStep = async () => {
  submitIdentifier("commander@example.com");
  await screen.findByText(wholeText("We sent a code to c***@example.com."));
};

describe("SignInForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    signIn = makeSignIn();
    setActive = vi.fn().mockResolvedValue(undefined);
    mockUseSignIn.mockImplementation(() => ({
      signIn,
      errors: {},
      fetchStatus: "idle",
    }));
    mockUseClerk.mockReturnValue({
      client: { lastActiveSessionId: null },
      setActive,
    });
    clerkLoaded();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders the whole form before Clerk has loaded", () => {
    clerkLoading();
    render(<SignInForm />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Sign in" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Continue to Earth Doom")).toBeInTheDocument();
    expect(identifierInput()).toHaveAttribute("name", "identifier");
    expect(identifierInput()).toHaveAttribute("id", "identifier");
    expect(
      screen.getByRole("button", { name: "Continue" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/No account yet\?/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create one" })).toHaveAttribute(
      "href",
      "/register",
    );
  });

  it("asks for an email or username without calling Clerk", async () => {
    render(<SignInForm />);
    submitIdentifier("   ");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter your email address or username.",
    );
    expect(identifierInput()).toHaveAttribute("aria-invalid", "true");
    expect(signIn.create).not.toHaveBeenCalled();
  });

  it("signs in with an emailed code and activates the new session", async () => {
    render(<SignInForm />);
    submitIdentifier("  commander@example.com ");
    await screen.findByText(wholeText("We sent a code to c***@example.com."));
    expect(signIn.create).toHaveBeenCalledWith({
      identifier: "commander@example.com",
    });
    expect(signIn.emailCode.sendCode).toHaveBeenCalledWith();
    expect(codeInput()).toHaveAttribute("name", "code");
    expect(codeInput()).toHaveAttribute("id", "code");

    submitCode(" 123 456 ");
    await waitFor(() => expect(signIn.finalize).toHaveBeenCalledWith());
    expect(signIn.emailCode.verifyCode).toHaveBeenCalledWith({
      code: "123456",
    });
    const button = await screen.findByRole("button", { name: "Signing in…" });
    expect(button).toBeDisabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(setActive).not.toHaveBeenCalled();
  });

  it("signs in with a username too", async () => {
    render(<SignInForm />);
    submitIdentifier("commander");
    await screen.findByText(wholeText("We sent a code to c***@example.com."));
    expect(signIn.create).toHaveBeenCalledWith({ identifier: "commander" });
  });

  it("points an unknown account to sign-up and keeps what was typed", async () => {
    signIn.create.mockResolvedValue({
      error: apiError("form_identifier_not_found"),
    });
    render(<SignInForm />);
    submitIdentifier("nobody@example.com");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No account uses that email or username.",
    );
    expect(
      screen.getByRole("link", { name: "Create an account" }),
    ).toHaveAttribute("href", "/register");
    expect(identifierInput()).toHaveValue("nobody@example.com");
    expect(identifierInput()).toHaveAttribute("aria-invalid", "true");
    expect(signIn.emailCode.sendCode).not.toHaveBeenCalled();
  });

  it("explains a wrong code and lets the visitor try again", async () => {
    signIn.emailCode.verifyCode.mockResolvedValueOnce({
      error: apiError("form_code_incorrect"),
    });
    render(<SignInForm />);
    await reachCodeStep();
    submitCode("000000");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That code isn't right. Check the email and try again.",
    );
    expect(codeInput()).toHaveAttribute("aria-invalid", "true");
    expect(signIn.finalize).not.toHaveBeenCalled();

    submitCode("123456");
    await waitFor(() => expect(signIn.finalize).toHaveBeenCalled());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("says so when the account can't use an email code", async () => {
    signIn = makeSignIn([{ strategy: "password" }]);
    signIn.emailCode.sendCode.mockResolvedValue({
      error: new ClerkRuntimeError("No email code factor", {
        code: "factor_not_found",
      }),
    });
    render(<SignInForm />);
    submitIdentifier("commander@example.com");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      UNSUPPORTED_STEP.message,
    );
    expect(screen.queryByLabelText("Code")).not.toBeInTheDocument();
  });

  it("says so when Clerk asks for another step after the code", async () => {
    signIn.emailCode.verifyCode.mockImplementation(async () => {
      signIn.status = "needs_second_factor";
      return ok;
    });
    render(<SignInForm />);
    await reachCodeStep();
    submitCode("123456");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      UNSUPPORTED_STEP.message,
    );
    expect(signIn.finalize).not.toHaveBeenCalled();
  });

  it("shows a generic error when a call throws instead of returning an error", async () => {
    signIn.emailCode.sendCode.mockRejectedValue(new Error("network down"));
    render(<SignInForm />);
    submitIdentifier("commander@example.com");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong. Try again.",
    );
  });

  it("only lets the visitor resend a code after a cooldown", async () => {
    vi.useFakeTimers();
    render(<SignInForm />);
    await reachCodeStep();

    const waiting = screen.getByRole("button", {
      name: /^Send a new code \(\d+s\)$/,
    });
    expect(waiting).toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(RESEND_COOLDOWN_SECONDS * 1000);
    });
    const resend = screen.getByRole("button", { name: "Send a new code" });
    expect(resend).toBeEnabled();

    fireEvent.click(resend);
    await waitFor(() =>
      expect(signIn.emailCode.sendCode).toHaveBeenCalledTimes(2),
    );
    expect(signIn.emailCode.sendCode).toHaveBeenLastCalledWith();
    expect(
      await screen.findByRole("button", {
        name: `Send a new code (${RESEND_COOLDOWN_SECONDS}s)`,
      }),
    ).toBeDisabled();
  });

  it("explains a failed resend", async () => {
    vi.useFakeTimers();
    render(<SignInForm />);
    await reachCodeStep();
    act(() => {
      vi.advanceTimersByTime(RESEND_COOLDOWN_SECONDS * 1000);
    });
    signIn.emailCode.sendCode.mockResolvedValueOnce({
      error: apiError("too_many_requests", { status: 429 }),
    });
    fireEvent.click(screen.getByRole("button", { name: "Send a new code" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many attempts. Wait a minute and try again.",
    );
    expect(
      screen.getByRole("button", { name: "Send a new code" }),
    ).toBeEnabled();
  });

  it("goes back to the first step with the identifier filled in", async () => {
    render(<SignInForm />);
    await reachCodeStep();
    fireEvent.click(
      screen.getByRole("button", { name: "Use a different email or username" }),
    );
    expect(signIn.reset).toHaveBeenCalled();
    expect(identifierInput()).toHaveValue("commander@example.com");
    expect(screen.queryByLabelText("Code")).not.toBeInTheDocument();
  });

  it("starts the next attempt on the sign-in Clerk swaps in after a reset", async () => {
    render(<SignInForm />);
    await reachCodeStep();
    const first = signIn;
    // Clerk replaces the sign-in on reset, and the hook re-renders with the new one
    first.reset.mockImplementation(async () => {
      signIn = makeSignIn();
      return ok;
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Use a different email or username" }),
    );
    fireEvent.change(identifierInput(), {
      target: { value: "other@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByText(wholeText("We sent a code to c***@example.com."));
    expect(signIn.create).toHaveBeenCalledWith({
      identifier: "other@example.com",
    });
    expect(first.create).toHaveBeenCalledTimes(1);
  });

  it("switches to the existing session when the browser is already signed in", async () => {
    mockUseClerk.mockReturnValue({
      client: { lastActiveSessionId: "sess_last" },
      setActive,
    });
    signIn.create.mockResolvedValue({ error: apiError("session_exists") });
    render(<SignInForm />);
    submitIdentifier("commander@example.com");
    await waitFor(() =>
      expect(setActive).toHaveBeenCalledWith({ session: "sess_last" }),
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("switches to the session Clerk names when the identifier is already signed in", async () => {
    signIn.create.mockResolvedValue({
      error: apiError("identifier_already_signed_in", {
        sessionId: "sess_other",
      }),
    });
    render(<SignInForm />);
    submitIdentifier("commander@example.com");
    await waitFor(() =>
      expect(setActive).toHaveBeenCalledWith({ session: "sess_other" }),
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("waits for Clerk to load when the visitor submits early", async () => {
    clerkLoading();
    const { rerender } = render(<SignInForm />);
    submitIdentifier("commander@example.com");
    expect(
      await screen.findByRole("button", { name: "Sending code…" }),
    ).toBeInTheDocument();
    expect(signIn.create).not.toHaveBeenCalled();

    clerkLoaded();
    rerender(<SignInForm />);
    await screen.findByText(wholeText("We sent a code to c***@example.com."));
    expect(signIn.create).toHaveBeenCalledWith({
      identifier: "commander@example.com",
    });
  });

  it("gives up with a connection message if Clerk never loads", async () => {
    vi.useFakeTimers();
    clerkLoading();
    render(<SignInForm />);
    submitIdentifier("commander@example.com");
    await act(async () => {
      vi.advanceTimersByTime(CLERK_TIMEOUT_MS);
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't reach the sign-in service. Check your connection and try again.",
    );
    expect(signIn.create).not.toHaveBeenCalled();
    expect(identifierInput()).toHaveValue("commander@example.com");
  });
  it("treats a missing identifier field as empty", async () => {
    render(<SignInForm />);
    const form = identifierInput().closest("form")!;
    identifierInput().remove();
    fireEvent.submit(form);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter your email address or username.",
    );
    expect(signIn.create).not.toHaveBeenCalled();
  });

  it("shows an error when Clerk sends a code but lists no email-code factor", async () => {
    signIn = makeSignIn([{ strategy: "password" }]);
    render(<SignInForm />);
    submitIdentifier("commander@example.com");
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByLabelText("Code")).not.toBeInTheDocument();
  });

  it("submits an empty code when the code field is missing", async () => {
    render(<SignInForm />);
    await reachCodeStep();
    const form = codeInput().closest("form")!;
    codeInput().remove();
    fireEvent.submit(form);
    await waitFor(() =>
      expect(signIn.emailCode.verifyCode).toHaveBeenCalledWith({ code: "" }),
    );
  });

  it("switches to the existing session when verifying the code finds one", async () => {
    signIn.emailCode.verifyCode.mockResolvedValue({
      error: apiError("identifier_already_signed_in", {
        sessionId: "sess_other",
      }),
    });
    render(<SignInForm />);
    await reachCodeStep();
    submitCode("123456");
    await waitFor(() =>
      expect(setActive).toHaveBeenCalledWith({ session: "sess_other" }),
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("explains a failed finalize", async () => {
    signIn.finalize.mockResolvedValue({
      error: apiError("too_many_requests", { status: 429 }),
    });
    render(<SignInForm />);
    await reachCodeStep();
    submitCode("123456");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many attempts. Wait a minute and try again.",
    );
  });

  it("shows a generic error when verifying the code throws", async () => {
    signIn.emailCode.verifyCode.mockRejectedValue(new Error("network down"));
    render(<SignInForm />);
    await reachCodeStep();
    submitCode("123456");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong. Try again.",
    );
  });

  it("shows a generic error when a resend throws", async () => {
    vi.useFakeTimers();
    render(<SignInForm />);
    await reachCodeStep();
    act(() => {
      vi.advanceTimersByTime(RESEND_COOLDOWN_SECONDS * 1000);
    });
    signIn.emailCode.sendCode.mockRejectedValueOnce(new Error("network down"));
    fireEvent.click(screen.getByRole("button", { name: "Send a new code" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong. Try again.",
    );
  });

  it("still goes back when resetting the sign-in fails", async () => {
    render(<SignInForm />);
    await reachCodeStep();
    signIn.reset.mockRejectedValue(new Error("offline"));
    fireEvent.click(
      screen.getByRole("button", { name: "Use a different email or username" }),
    );
    await waitFor(() => expect(signIn.reset).toHaveBeenCalled());
    expect(identifierInput()).toHaveValue("commander@example.com");
  });
});
