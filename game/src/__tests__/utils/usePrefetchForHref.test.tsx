import { renderHook } from "@testing-library/react";

const mockPrefetchMail = jest.fn();
const mockPrefetchAll = jest.fn();
const mockPrefetchNews = jest.fn();
const mockPrefetchIncoming = jest.fn();
const mockPrefetchTags = jest.fn();
const mockUser = { current: { username: "admin" } as { username: string } | null };

jest.mock("@clerk/nextjs", () => ({
  useUser: () => ({ user: mockUser.current }),
}));
jest.mock("@/utils/api", () => ({
  api: {
    useUtils: () => ({
      paMail: { getAllMailByNick: { prefetch: mockPrefetchMail } },
      paNews: { getAllNewsByUserId: { prefetch: mockPrefetchNews } },
      paUsers: {
        getAll: { prefetch: mockPrefetchAll },
        getContinentIncoming: { prefetch: mockPrefetchIncoming },
      },
      paTag: { getAll: { prefetch: mockPrefetchTags } },
    }),
  },
}));

import { usePrefetchForHref } from "@/utils/usePrefetchForHref";

describe("usePrefetchForHref", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUser.current = { username: "admin" };
  });

  it("prefetches the page query for a data page, keyed like the page", () => {
    const { result } = renderHook(() => usePrefetchForHref());
    result.current("/mail");
    result.current("/ranking");
    expect(mockPrefetchMail).toHaveBeenCalledWith({ nick: "admin" });
    expect(mockPrefetchAll).toHaveBeenCalledTimes(1);
  });

  it("does nothing for pages without their own query", () => {
    const { result } = renderHook(() => usePrefetchForHref());
    result.current("/construct");
    expect(mockPrefetchMail).not.toHaveBeenCalled();
    expect(mockPrefetchAll).not.toHaveBeenCalled();
  });

  it("does nothing before the user is known", () => {
    mockUser.current = null;
    const { result } = renderHook(() => usePrefetchForHref());
    result.current("/mail");
    expect(mockPrefetchMail).not.toHaveBeenCalled();
  });

  it("maps every data page to its query", () => {
    const { result } = renderHook(() => usePrefetchForHref());
    ["/news", "/contnews", "/country", "/alliance"].forEach((href) =>
      result.current(href),
    );
    expect(mockPrefetchNews).toHaveBeenCalledWith({ nick: "admin" });
    expect(mockPrefetchIncoming).toHaveBeenCalledWith({ nick: "admin" });
    expect(mockPrefetchAll).toHaveBeenCalledTimes(1);
    expect(mockPrefetchTags).toHaveBeenCalledTimes(1);
  });
});
