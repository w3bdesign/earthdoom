import type { ComponentProps } from "react";
import type { ClerkProvider } from "@clerk/nextjs";

type Appearance = NonNullable<
  ComponentProps<typeof ClerkProvider>["appearance"]
>;

/**
 * Design tokens from `src/styles/globals.css`, as literal colours: Clerk derives
 * shades (hover, borders, muted text) from these, so they can't be CSS variables.
 * `clerk-appearance.test.ts` fails if they drift from the stylesheet.
 */
export const CLERK_TOKENS = {
  panel: "#111a26",
  raised: "#172231",
  sunken: "#0c131c",
  line: "#223044",
  field: "#66778d",
  ink: "#e7edf5",
  muted: "#9aa9bc",
  accent: "#4cc3f2",
  "accent-ink": "#05131d",
  hostile: "#f68a8a",
  friendly: "#5fd68f",
  caution: "#f2c45a",
} as const;

const t = CLERK_TOKENS;

/** Dark Clerk theme matching the game's panels, fields and accent. */
export const clerkAppearance: Appearance = {
  variables: {
    colorBackground: t.panel,
    colorForeground: t.ink,
    colorMutedForeground: t.muted,
    colorNeutral: t.ink,
    colorBorder: t.line,
    colorInput: t.sunken,
    colorInputForeground: t.ink,
    colorPrimary: t.accent,
    colorPrimaryForeground: t["accent-ink"],
    // v7 draws the ring at full opacity; 4d (30%) keeps it as soft as the focus shadow
    colorRing: `${t.accent}4d`,
    colorDanger: t.hostile,
    colorSuccess: t.friendly,
    colorWarning: t.caution,
    colorShadow: "#000000",
    colorModalBackdrop: "rgb(0 0 0 / 0.7)",
    fontFamily: "var(--font-archivo), ui-sans-serif, system-ui, sans-serif",
    borderRadius: "0.5rem",
  },
  // Same edges as the game's own fields and secondary buttons (Clerk's derived
  // borders are too faint on a dark panel)
  elements: {
    // Clerk draws edges with box-shadow, not border
    formFieldInput: {
      boxShadow: `0 0 0 1px ${t.field}`,
      "&:focus": {
        boxShadow: `0 0 0 1px ${t.accent}, 0 0 0 4px ${t.accent}4d`,
      },
    },
    // Hide the "Secured by Clerk" badge, which is a sibling of the
    // "Don't have an account? Sign up" row; keep that row
    footer: {
      "& > :not(.cl-footerAction)": { display: "none" },
    },
    socialButtonsBlockButton: {
      backgroundColor: t.raised,
      boxShadow: `0 0 0 1px ${t.line}`,
    },
  },
};
