import { isCrossOriginWrite } from "@/server/sameOrigin";

const URL_ = "https://game.earthdoom.example/api/trpc/paMail.sendMail";

const headers = (values: Record<string, string>) => ({
  get: (name: string) => values[name.toLowerCase()] ?? null,
});

describe("isCrossOriginWrite", () => {
  it("allows a same-origin POST", () => {
    expect(
      isCrossOriginWrite(
        "POST",
        headers({
          origin: "https://game.earthdoom.example",
          host: "game.earthdoom.example",
        }),
        URL_,
      ),
    ).toBe(false);
  });

  it("matches the forwarded host behind a proxy", () => {
    expect(
      isCrossOriginWrite(
        "POST",
        headers({
          origin: "https://game.earthdoom.example",
          host: "10.0.0.5:3000",
          "x-forwarded-host": "game.earthdoom.example",
        }),
        "http://10.0.0.5:3000/api/trpc/x",
      ),
    ).toBe(false);
  });

  it.each([
    ["the blog (same site, other origin)", "https://www.earthdoom.example"],
    ["another site", "https://evil.example"],
    ["an opaque origin", "null"],
  ])("blocks a POST from %s", (_name, origin) => {
    expect(
      isCrossOriginWrite(
        "POST",
        headers({ origin, host: "game.earthdoom.example" }),
        URL_,
      ),
    ).toBe(true);
  });

  it("blocks a request the browser marks as cross-site", () => {
    expect(
      isCrossOriginWrite(
        "POST",
        headers({
          "sec-fetch-site": "cross-site",
          host: "game.earthdoom.example",
        }),
        URL_,
      ),
    ).toBe(true);
  });

  it("leaves reads alone", () => {
    expect(
      isCrossOriginWrite(
        "GET",
        headers({
          origin: "https://evil.example",
          host: "game.earthdoom.example",
        }),
        URL_,
      ),
    ).toBe(false);
  });

  it("lets non-browser clients without Origin reach the normal auth checks", () => {
    expect(
      isCrossOriginWrite(
        "POST",
        headers({ host: "game.earthdoom.example" }),
        URL_,
      ),
    ).toBe(false);
  });
});
