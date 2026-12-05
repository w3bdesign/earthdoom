import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { type ReactNode } from "react";

import type * as QueryClientModule from "@/utils/query-client";

const mocks = vi.hoisted(() => ({
  loggerLink: vi.fn((opts: unknown) => ({ kind: "logger", opts })),
  httpBatchLink: vi.fn((opts: unknown) => ({ kind: "batch", opts })),
  createClient: vi.fn((opts: unknown) => ({ client: true, opts })),
  makeQueryClient: vi.fn(),
}));

vi.mock("@trpc/client", () => ({
  loggerLink: mocks.loggerLink,
  httpBatchLink: mocks.httpBatchLink,
}));

vi.mock("@tanstack/react-query-devtools", () => ({
  ReactQueryDevtools: () => <span>devtools</span>,
}));

vi.mock("@/utils/api", () => ({
  api: {
    createClient: mocks.createClient,
    Provider: ({ children }: { children: ReactNode }) => (
      <div data-testid="trpc-provider">{children}</div>
    ),
  },
}));

vi.mock("@/utils/query-client", async () => {
  const actual = await vi.importActual<typeof QueryClientModule>(
    "@/utils/query-client",
  );
  mocks.makeQueryClient.mockImplementation(actual.makeQueryClient);
  return { makeQueryClient: mocks.makeQueryClient };
});

import { TRPCReactProvider } from "@/utils/trpc-provider";

type LoggerOpts = {
  enabled: (o: { direction: "up" | "down"; result?: unknown }) => boolean;
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("TRPCReactProvider (browser)", () => {
  it("renders children with a relative tRPC url and reuses one QueryClient", () => {
    vi.stubEnv("NODE_ENV", "development");
    const { rerender } = render(
      <TRPCReactProvider>
        <span>child</span>
      </TRPCReactProvider>,
    );
    expect(screen.getByTestId("trpc-provider")).toHaveTextContent("child");
    expect(screen.getByText("devtools")).toBeInTheDocument();
    expect(mocks.httpBatchLink).toHaveBeenCalledWith(
      expect.objectContaining({ url: "/api/trpc" }),
    );

    rerender(
      <TRPCReactProvider>
        <span>again</span>
      </TRPCReactProvider>,
    );
    render(
      <TRPCReactProvider>
        <span>second</span>
      </TRPCReactProvider>,
    );
    // The browser QueryClient is created once and then cached
    expect(mocks.makeQueryClient).toHaveBeenCalledTimes(1);
  });

  it("logs everything in development", () => {
    vi.stubEnv("NODE_ENV", "development");
    render(<TRPCReactProvider>x</TRPCReactProvider>);
    const { enabled } = mocks.loggerLink.mock.calls.at(-1)![0] as LoggerOpts;
    expect(enabled({ direction: "up" })).toBe(true);
  });

  it("only logs failed responses outside development and hides devtools in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    render(<TRPCReactProvider>x</TRPCReactProvider>);
    expect(screen.queryByText("devtools")).not.toBeInTheDocument();
    const { enabled } = mocks.loggerLink.mock.calls.at(-1)![0] as LoggerOpts;
    expect(enabled({ direction: "up" })).toBe(false);
    expect(enabled({ direction: "down", result: { ok: true } })).toBe(false);
    expect(enabled({ direction: "down", result: new Error("boom") })).toBe(
      true,
    );
  });
});

describe("TRPCReactProvider (server render)", () => {
  const lastUrl = () =>
    (mocks.httpBatchLink.mock.calls.at(-1)![0] as { url: string }).url;
  const ssr = () => renderToString(<TRPCReactProvider>hi</TRPCReactProvider>);

  beforeEach(() => {
    // No window: getBaseUrl/getQueryClient take their server branches
    vi.stubGlobal("window", undefined);
    mocks.makeQueryClient.mockClear();
  });

  it("uses the Vercel url and a fresh QueryClient per render", () => {
    vi.stubEnv("VERCEL_URL", "earthdoom.example");
    expect(ssr()).toContain("hi");
    expect(lastUrl()).toBe("https://earthdoom.example/api/trpc");
    ssr();
    expect(mocks.makeQueryClient).toHaveBeenCalledTimes(2);
  });

  it("falls back to localhost with PORT", () => {
    vi.stubEnv("VERCEL_URL", "");
    vi.stubEnv("PORT", "4000");
    ssr();
    expect(lastUrl()).toBe("http://localhost:4000/api/trpc");
  });

  it("defaults to port 3000", () => {
    vi.stubEnv("VERCEL_URL", "");
    vi.stubEnv("PORT", undefined);
    ssr();
    expect(lastUrl()).toBe("http://localhost:3000/api/trpc");
  });
});
