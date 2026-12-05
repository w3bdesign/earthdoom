const mocks = vi.hoisted(() => ({
  env: { NODE_ENV: "development", DATABASE_URL: "postgresql://u:p@db.host/x" },
  PrismaPg: vi.fn(),
  PrismaClient: vi.fn(),
}));

vi.mock("@/env.mjs", () => ({
  get env() {
    return mocks.env;
  },
}));
vi.mock("@prisma/adapter-pg", () => ({
  PrismaPg: function (this: unknown, opts: unknown) {
    mocks.PrismaPg(opts);
  },
}));
vi.mock("@/generated/prisma/client", () => ({
  PrismaClient: function (this: { tag: string }, opts: unknown) {
    mocks.PrismaClient(opts);
    this.tag = "fresh";
  },
}));

const globalForPrisma = globalThis as unknown as { prisma?: unknown };

const loadPrisma = async () => {
  vi.resetModules();
  return (await import("@/server/db")).prisma as unknown as { tag: string };
};

beforeEach(() => {
  delete globalForPrisma.prisma;
  mocks.PrismaPg.mockClear();
  mocks.PrismaClient.mockClear();
  mocks.env.NODE_ENV = "development";
  mocks.env.DATABASE_URL = "postgresql://u:p@db.host/x";
});

afterAll(() => {
  delete globalForPrisma.prisma;
});

describe("prisma client", () => {
  it("connects through the pg adapter with TLS for a remote database", async () => {
    const prisma = await loadPrisma();

    expect(prisma.tag).toBe("fresh");
    expect(mocks.PrismaPg).toHaveBeenCalledWith({
      connectionString: "postgresql://u:p@db.host/x",
      ssl: true,
      connectionTimeoutMillis: 5000,
    });
    expect(mocks.PrismaClient).toHaveBeenCalledWith({
      adapter: expect.any(Object),
    });
  });

  it("disables TLS for a local database", async () => {
    mocks.env.DATABASE_URL = "postgresql://u:p@localhost:5432/x";
    await loadPrisma();
    expect(mocks.PrismaPg).toHaveBeenCalledWith(
      expect.objectContaining({ ssl: false }),
    );
  });

  it("reuses one client across reloads outside production", async () => {
    const first = await loadPrisma();
    expect(globalForPrisma.prisma).toBe(first);

    const second = await loadPrisma();
    expect(second).toBe(first);
    expect(mocks.PrismaClient).toHaveBeenCalledTimes(1);
  });

  it("never caches the client on globalThis in production", async () => {
    mocks.env.NODE_ENV = "production";
    await loadPrisma();
    expect(globalForPrisma.prisma).toBeUndefined();
  });
});
