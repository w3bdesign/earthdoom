import { api } from "@/utils/api";

describe("api (tRPC React client)", () => {
  it("exposes the React Query hooks and provider", () => {
    expect(typeof api.useUtils).toBe("function");
    expect(typeof api.Provider).toBe("function");
    expect(typeof api.createClient).toBe("function");
  });
});
