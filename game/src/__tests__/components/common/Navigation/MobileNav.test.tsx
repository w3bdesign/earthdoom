import React from "react";
import { act, render, screen, fireEvent, within } from "@testing-library/react";

import MobileNav from "../../../../components/common/Navigation/MobileNav";

const mockPathname = { current: "/" };
vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname.current,
}));

const tabBar = () => screen.getByRole("navigation", { name: "Primary" });
const more = () => screen.getByRole("button", { name: "More" });

describe("MobileNav", () => {
  beforeEach(() => {
    mockPathname.current = "/";
  });

  it("renders the four tabs and a More button", () => {
    render(<MobileNav />);
    const links = within(tabBar()).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual([
      "Overview",
      "Build",
      "Military",
      "Mail",
    ]);
    expect(more()).toHaveAttribute("aria-expanded", "false");
  });

  it("marks the current tab", () => {
    mockPathname.current = "/military";
    render(<MobileNav />);
    expect(
      within(tabBar()).getByRole("link", { name: "Military" }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("highlights More on pages that have no tab", () => {
    mockPathname.current = "/ranking";
    render(<MobileNav />);
    expect(more().className).toContain("text-accent");
  });

  it("shows unread mail on the Mail tab", () => {
    render(<MobileNav unreadMail={2} />);
    expect(
      within(tabBar()).getByRole("link", { name: /Mail/ }),
    ).toHaveTextContent("2 unread");
  });

  it("opens a sheet with every page and focuses it", () => {
    render(<MobileNav />);
    fireEvent.click(more());
    const sheet = screen.getByRole("dialog", { name: "All pages" });
    expect(more()).toHaveAttribute("aria-expanded", "true");
    expect(within(sheet).getByText("Account")).toBeInTheDocument();
    expect(
      within(sheet).getByRole("link", { name: "Ranking" }),
    ).toBeInTheDocument();
    expect(sheet.contains(document.activeElement)).toBe(true);
  });

  it("closes with the Close button and returns focus to More", () => {
    render(<MobileNav />);
    more().focus();
    fireEvent.click(more());
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(more()).toHaveFocus();
  });

  it("unmounts when the browser closes it (Escape, back gesture)", () => {
    render(<MobileNav />);
    fireEvent.click(more());
    act(() => screen.getByRole<HTMLDialogElement>("dialog").close());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes when the window grows to the sidebar layout", () => {
    const listeners: (() => void)[] = [];
    const original = window.matchMedia;
    window.matchMedia = (() => ({
      addEventListener: (_type: string, listener: () => void) =>
        listeners.push(listener),
      removeEventListener: vi.fn(),
    })) as unknown as typeof window.matchMedia;
    render(<MobileNav />);
    fireEvent.click(more());
    act(() => listeners.forEach((listener) => listener()));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    window.matchMedia = original;
  });

  it("closes after choosing a page", () => {
    render(<MobileNav />);
    fireEvent.click(more());
    const sheet = screen.getByRole("dialog", { name: "All pages" });
    fireEvent.click(within(sheet).getByRole("link", { name: "Ranking" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("reports hover, focus and touch on a tab as navigation intent", () => {
    const onIntent = vi.fn();
    render(<MobileNav onIntent={onIntent} />);
    const mail = within(tabBar()).getByRole("link", { name: "Mail" });
    fireEvent.mouseEnter(mail);
    fireEvent.focus(mail);
    fireEvent.touchStart(mail);
    expect(onIntent).toHaveBeenCalledTimes(3);
    expect(onIntent).toHaveBeenCalledWith("/mail");
  });
});
