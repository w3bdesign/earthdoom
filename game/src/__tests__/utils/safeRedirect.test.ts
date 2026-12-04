import { getSafeRedirect } from "@/utils/safeRedirect";

const origin = "https://earthdoom.example";

describe("getSafeRedirect", () => {
  it("returns the same-origin path, query and hash", () => {
    const search = `?redirect_url=${encodeURIComponent(`${origin}/mail?nick=Bob#x`)}`;
    expect(getSafeRedirect(search, origin)).toBe("/mail?nick=Bob#x");
  });

  it("accepts relative paths", () => {
    expect(getSafeRedirect("?redirect_url=%2Franking", origin)).toBe(
      "/ranking",
    );
  });

  it.each([
    ["missing", ""],
    [
      "external",
      `?redirect_url=${encodeURIComponent("https://evil.example/")}`,
    ],
    ["protocol-relative", "?redirect_url=%2F%2Fevil.example"],
    ["login loop", "?redirect_url=%2Flogin"],
    // Same origin after resolving, but the path itself is protocol-relative
    [
      "dot-segment bypass",
      `?redirect_url=${encodeURIComponent("/.//evil.example")}`,
    ],
    [
      "dot-dot bypass",
      `?redirect_url=${encodeURIComponent("/..//evil.example/x")}`,
    ],
    [
      "absolute same-origin bypass",
      `?redirect_url=${encodeURIComponent(`${origin}//evil.example`)}`,
    ],
    ["backslash", `?redirect_url=${encodeURIComponent("/\\evil.example")}`],
    [
      "tab-split slashes",
      `?redirect_url=${encodeURIComponent("/\t/evil.example")}`,
    ],
  ])("rejects %s", (_name, search) => {
    expect(getSafeRedirect(search, origin)).toBeNull();
  });

  it("returns null for a URL that cannot be parsed", () => {
    expect(
      getSafeRedirect(
        `?redirect_url=${encodeURIComponent("http://[::1")}`,
        origin,
      ),
    ).toBeNull();
  });
});
