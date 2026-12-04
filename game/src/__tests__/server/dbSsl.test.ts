import { getDbSsl } from "@/server/dbSsl";

describe("getDbSsl", () => {
  it.each([
    "postgresql://u:p@localhost:5432/earthdoom",
    "postgresql://u:p@127.0.0.1/earthdoom",
    "postgresql://u:p@[::1]:5432/earthdoom",
  ])("disables TLS for a local database (%s)", (url) => {
    expect(getDbSsl(url)).toBe(false);
  });

  it("enables TLS for a hosted database without sslmode", () => {
    expect(
      getDbSsl("postgresql://u:p@dpg-x-a.frankfurt-postgres.render.com/db"),
    ).toBe(true);
  });
});
