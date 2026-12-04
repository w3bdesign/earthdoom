import fs from "fs";
import path from "path";

import { CLERK_TOKENS, clerkAppearance } from "@/utils/clerk-appearance";

const css = fs.readFileSync(
  path.join(process.cwd(), "src/styles/globals.css"),
  "utf8",
);
const cssToken = (name: string) =>
  css
    .match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{3,8})`))?.[1]
    ?.toLowerCase();

describe("clerkAppearance", () => {
  it.each(Object.entries(CLERK_TOKENS))(
    "%s matches globals.css",
    (name, value) => {
      expect(cssToken(name)).toBe(value);
    },
  );

  it("uses the dark panel surface and accent instead of Clerk's white defaults", () => {
    expect(clerkAppearance.variables).toMatchObject({
      colorBackground: CLERK_TOKENS.panel,
      colorForeground: CLERK_TOKENS.ink,
      colorInput: CLERK_TOKENS.sunken,
      colorPrimary: CLERK_TOKENS.accent,
    });
  });
});
