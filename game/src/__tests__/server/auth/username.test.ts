const mockGetUser = jest.fn();
jest.mock("@clerk/nextjs/server", () => ({
  clerkClient: async () => ({ users: { getUser: mockGetUser } }),
}));

import { clearUsernameCache, getUsername } from "@/server/auth/username";

describe("getUsername", () => {
  beforeEach(() => {
    jest.useRealTimers();
    clearUsernameCache();
    mockGetUser.mockReset().mockResolvedValue({ username: "alice" });
  });

  it("returns undefined without a user id", async () => {
    await expect(getUsername(null)).resolves.toBeUndefined();
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it("prefers the session-token claim and never calls Clerk", async () => {
    await expect(getUsername("u1", { username: "from-claim" })).resolves.toBe(
      "from-claim",
    );
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it("calls Clerk once and then serves the cached username", async () => {
    await expect(getUsername("u1")).resolves.toBe("alice");
    await expect(getUsername("u1")).resolves.toBe("alice");
    expect(mockGetUser).toHaveBeenCalledTimes(1);
  });

  it("keys the cache by user id", async () => {
    mockGetUser
      .mockResolvedValueOnce({ username: "alice" })
      .mockResolvedValueOnce({ username: "bob" });
    await expect(getUsername("u1")).resolves.toBe("alice");
    await expect(getUsername("u2")).resolves.toBe("bob");
  });

  it("looks the user up again after the 1 minute TTL", async () => {
    jest.useFakeTimers();
    await getUsername("u1");
    jest.advanceTimersByTime(60 * 1000 + 1);
    await getUsername("u1");
    expect(mockGetUser).toHaveBeenCalledTimes(2);
  });

  it("returns undefined and does not cache when Clerk fails", async () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    mockGetUser.mockRejectedValueOnce(new Error("clerk down"));
    await expect(getUsername("u1")).resolves.toBeUndefined();
    await expect(getUsername("u1")).resolves.toBe("alice");
  });

  it("falls back to Clerk when the session claim is empty", async () => {
    await expect(getUsername("u1", { username: "" })).resolves.toBe("alice");
    expect(mockGetUser).toHaveBeenCalledWith("u1");
  });

  it("evicts the oldest entry once 1000 users are cached", async () => {
    mockGetUser.mockImplementation(async (id: string) => ({ username: id }));
    for (let i = 0; i < 1000; i++) await getUsername(`u${i}`);
    expect(mockGetUser).toHaveBeenCalledTimes(1000);

    await getUsername("u1000"); // pushes out u0
    await getUsername("u1"); // still cached
    expect(mockGetUser).toHaveBeenCalledTimes(1001);

    await getUsername("u0"); // looked up again
    expect(mockGetUser).toHaveBeenCalledTimes(1002);
  });

  it("does not cache a missing username (new accounts)", async () => {
    mockGetUser.mockResolvedValueOnce({ username: null });
    await expect(getUsername("u1")).resolves.toBeUndefined();
    await expect(getUsername("u1")).resolves.toBe("alice");
  });
});
