/** True when the link points at the current page. */
export const isActive = (href: string, pathname: string | undefined) =>
  href === "/" ? pathname === "/" : !!pathname?.startsWith(href);

/** The `active` and `count` props for a NavLink; only Mail shows an unread count. */
export const navLinkState = (
  href: string,
  pathname: string | undefined,
  unreadMail: number,
) => ({
  active: isActive(href, pathname),
  count: href === "/mail" ? unreadMail : 0,
});
