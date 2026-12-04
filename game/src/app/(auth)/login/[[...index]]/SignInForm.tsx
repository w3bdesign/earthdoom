"use client";

import Link from "next/link";
import {
  useActionState,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useAuth, useClerk, useSignIn } from "@clerk/nextjs";
import type {
  EmailCodeFactor,
  SignInFutureResource,
} from "@clerk/nextjs/types";

import { Button } from "@/components/common/Button";
import Alert from "@/components/ui/Alert";
import Field, { INPUT_CLASS } from "@/components/ui/Field";

import {
  ClerkUnavailableError,
  describeSignInError,
  existingSessionId,
  UNSUPPORTED_STEP,
  type SignInError,
} from "./signInErrors";

/** How long a submit waits for Clerk's script before giving up. */
export const CLERK_TIMEOUT_MS = 15_000;
/** Seconds before another code can be requested. */
export const RESEND_COOLDOWN_SECONDS = 30;

/** A sign-in waiting for the emailed code. */
interface CodeStepState {
  identifier: string;
  /** The masked email the code went to, e.g. "j***@example.com". */
  safeIdentifier: string;
}

const ERROR_ID = "sign-in-error";
const LINK_CLASS = "font-semibold text-accent hover:underline";

const findEmailCodeFactor = (signIn: SignInFutureResource) =>
  signIn.supportedFirstFactors.find(
    (f): f is EmailCodeFactor => f.strategy === "email_code",
  );

/**
 * Returns a function that gives the current sign-in. Clerk swaps the object when
 * a new attempt starts (after `reset()`), so handlers read it when they run.
 */
const useCurrentSignIn = () => {
  const { signIn } = useSignIn();
  const latest = useRef(signIn);
  useEffect(() => {
    latest.current = signIn;
  });
  return useCallback(() => latest.current, []);
};

/**
 * Returns a function that resolves with the sign-in once Clerk has loaded.
 * The form is usable before that (it renders on the server), so a quick visitor
 * may submit first; the submit then waits, up to CLERK_TIMEOUT_MS. (Clerk would
 * queue the call itself, but without a timeout.)
 */
const useLoadedSignIn = () => {
  const { isLoaded } = useAuth();
  const currentSignIn = useCurrentSignIn();
  const loaded = useRef(isLoaded);
  const waiters = useRef(new Set<() => void>());

  useEffect(() => {
    loaded.current = isLoaded;
    if (!isLoaded) return;
    for (const waiter of waiters.current) waiter();
    waiters.current.clear();
  });

  return useCallback(
    () =>
      new Promise<SignInFutureResource>((resolve, reject) => {
        if (loaded.current) {
          resolve(currentSignIn());
          return;
        }
        const waiter = () => {
          clearTimeout(timer);
          resolve(currentSignIn());
        };
        const timer = setTimeout(() => {
          waiters.current.delete(waiter);
          reject(new ClerkUnavailableError());
        }, CLERK_TIMEOUT_MS);
        waiters.current.add(waiter);
      }),
    [currentSignIn],
  );
};

/**
 * If Clerk says this browser is already signed in (for example in another tab),
 * switches to that session instead of showing an error. Returns whether it did.
 */
const useActivateExistingSession = () => {
  const clerk = useClerk();
  return async (error: unknown): Promise<boolean> => {
    const sessionId = existingSessionId(
      error,
      clerk.client?.lastActiveSessionId,
    );
    if (!sessionId) return false;
    await clerk.setActive({ session: sessionId });
    return true;
  };
};

/**
 * Counts down `seconds` from mount and from each restart. Works from a fixed end
 * time, so a late or skipped tick never stretches the wait.
 */
const useCooldown = (seconds: number) => {
  const [endsAt, setEndsAt] = useState(() => Date.now() + seconds * 1000);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (Date.now() >= endsAt) return;
    const timer = setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= endsAt) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, [endsAt]);

  const restart = useCallback(() => {
    const time = Date.now();
    setNow(time);
    setEndsAt(time + seconds * 1000);
  }, [seconds]);

  const secondsLeft = Math.max(0, Math.ceil((endsAt - now) / 1000));
  return [secondsLeft, restart] as const;
};

const ErrorAlert = ({ error }: { error?: SignInError }) =>
  error ? (
    <div id={ERROR_ID}>
      <Alert
        tone="hostile"
        title={error.message}
        action={
          error.showRegisterLink ? (
            <Link href="/register" className={LINK_CLASS}>
              Create an account
            </Link>
          ) : undefined
        }
      />
    </div>
  ) : null;

/** Props that tie an input to the error alert while one is shown. */
const errorProps = (error?: SignInError) =>
  error ? { "aria-invalid": true, "aria-describedby": ERROR_ID } : {};

interface IdentifierResult {
  identifier: string;
  error?: SignInError;
}

/** Step 1: email or username, then Clerk emails a code. */
const IdentifierStep = ({
  defaultIdentifier,
  onCodeSent,
}: {
  defaultIdentifier: string;
  onCodeSent: (step: CodeStepState) => void;
}) => {
  const whenLoaded = useLoadedSignIn();
  const activateExistingSession = useActivateExistingSession();

  const [state, formAction, isPending] = useActionState<
    IdentifierResult,
    FormData
  >(
    async (_previous, formData) => {
      const identifier = String(formData.get("identifier") ?? "").trim();
      if (!identifier) {
        return {
          identifier,
          error: { message: "Enter your email address or username." },
        };
      }
      // Clerk returns most errors as `{ error }`; a few argument checks still throw
      const fail = async (error: unknown): Promise<IdentifierResult> => {
        if (await activateExistingSession(error)) return { identifier };
        return { identifier, error: describeSignInError(error) };
      };
      try {
        const signIn = await whenLoaded();
        const created = await signIn.create({ identifier });
        if (created.error) return await fail(created.error);
        // Clerk picks the account's email-code option (factor_not_found if none)
        const sent = await signIn.emailCode.sendCode();
        if (sent.error) return await fail(sent.error);
        const factor = findEmailCodeFactor(signIn);
        if (!factor) return await fail(null);
        onCodeSent({ identifier, safeIdentifier: factor.safeIdentifier });
        return { identifier };
      } catch (error) {
        return await fail(error);
      }
    },
    { identifier: defaultIdentifier },
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <ErrorAlert error={state.error} />
      <Field label="Email or username" htmlFor="identifier">
        <input
          id="identifier"
          name="identifier"
          type="text"
          // React resets the form after each submit; this puts the value back
          defaultValue={state.identifier}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          className={INPUT_CLASS}
          {...errorProps(state.error)}
        />
      </Field>
      <Button type="submit" disabled={isPending} extraClasses="w-full">
        {isPending ? "Sending code…" : "Continue"}
      </Button>
    </form>
  );
};

/** Step 2: the emailed code, then the session is activated. */
const CodeStep = ({
  step,
  onBack,
}: {
  step: CodeStepState;
  onBack: () => void;
}) => {
  const currentSignIn = useCurrentSignIn();
  const activateExistingSession = useActivateExistingSession();
  const [error, setError] = useState<SignInError>();
  const [isResending, setIsResending] = useState(false);
  const [secondsLeft, restartCooldown] = useCooldown(RESEND_COOLDOWN_SECONDS);

  const [state, formAction, isPending] = useActionState<
    { done: boolean },
    FormData
  >(
    async (_previous, formData) => {
      const code = String(formData.get("code") ?? "").replace(/\s/g, "");
      setError(undefined);
      const fail = async (err: unknown) => {
        if (await activateExistingSession(err)) return { done: true };
        setError(describeSignInError(err));
        return { done: false };
      };
      try {
        const signIn = currentSignIn();
        const verified = await signIn.emailCode.verifyCode({ code });
        if (verified.error) return await fail(verified.error);
        if (signIn.status !== "complete") {
          setError(UNSUPPORTED_STEP);
          return { done: false };
        }
        // No `navigate`: SignInPanel redirects once Clerk reports the user
        const finalized = await signIn.finalize();
        if (finalized.error) return await fail(finalized.error);
        return { done: true };
      } catch (err) {
        return await fail(err);
      }
    },
    { done: false },
  );

  const resend = async () => {
    setIsResending(true);
    setError(undefined);
    try {
      const { error: sendError } = await currentSignIn().emailCode.sendCode();
      if (sendError) setError(describeSignInError(sendError));
      else restartCooldown();
    } catch (err) {
      setError(describeSignInError(err));
    } finally {
      setIsResending(false);
    }
  };

  const back = () => {
    // Local only (no request); the next submit starts a fresh sign-in
    void currentSignIn()
      .reset()
      .catch(() => undefined);
    onBack();
  };

  const signingIn = isPending || state.done;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        {`We sent a code to ${step.safeIdentifier}.`}
      </p>
      <ErrorAlert error={error} />
      <Field label="Code" htmlFor="code">
        <input
          id="code"
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          required
          maxLength={6}
          className={INPUT_CLASS}
          {...errorProps(error)}
        />
      </Field>
      <Button type="submit" disabled={signingIn} extraClasses="w-full">
        {signingIn ? "Signing in…" : "Sign in"}
      </Button>
      <div className="flex flex-col gap-2">
        <Button
          variant="secondary"
          onClick={() => void resend()}
          disabled={secondsLeft > 0 || isResending || signingIn}
          extraClasses="w-full"
        >
          {secondsLeft > 0
            ? `Send a new code (${secondsLeft}s)`
            : "Send a new code"}
        </Button>
        <Button
          variant="ghost"
          onClick={back}
          disabled={signingIn}
          extraClasses="w-full"
        >
          Use a different email or username
        </Button>
      </div>
    </form>
  );
};

/**
 * Earth Doom's own sign-in form, on Clerk's API: an email or username, then the
 * code Clerk emails. It renders on the server without waiting for Clerk, so
 * there is no loading placeholder; Clerk only has to be ready when the visitor
 * submits. React captures a submit made before the page has hydrated and
 * replays it afterwards, so nothing ends up in the URL.
 *
 * Built on Clerk's Core 3 `useSignIn` (`@clerk/nextjs` v7): methods return
 * `{ error }` instead of throwing, and `signIn.finalize()` activates the session.
 */
const SignInForm = () => {
  const [codeStep, setCodeStep] = useState<CodeStepState | null>(null);
  const [identifier, setIdentifier] = useState("");

  return (
    <div className="w-full max-w-[25rem] rounded-lg border border-line bg-panel p-6 shadow-panel sm:p-8">
      <h1 className="text-xl font-semibold text-ink">Sign in</h1>
      <p className="mt-1 text-sm text-muted">Continue to Earth Doom</p>
      <div className="mt-6">
        {codeStep ? (
          <CodeStep
            step={codeStep}
            onBack={() => {
              setIdentifier(codeStep.identifier);
              setCodeStep(null);
            }}
          />
        ) : (
          <IdentifierStep
            defaultIdentifier={identifier}
            onCodeSent={setCodeStep}
          />
        )}
      </div>
      <p className="mt-6 border-t border-line pt-4 text-sm text-muted">
        <span>No account yet?</span>{" "}
        <Link href="/register" className={LINK_CLASS}>
          Create one
        </Link>
      </p>
    </div>
  );
};

export default SignInForm;
