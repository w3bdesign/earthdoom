const nextJest = require('next/jest');

const createJestConfig = nextJest({
  dir: './',
});

const customJestConfig = {
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  testEnvironment: 'jest-environment-jsdom',
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^server/(.*)$': '<rootDir>/src/server/$1',
    '^@prisma/client$': '<rootDir>/node_modules/@prisma/client',
  },
  moduleDirectories: ['node_modules', '<rootDir>/'],
  testPathIgnorePatterns: ['<rootDir>/.next/', '<rootDir>/node_modules/'],
  transform: {
    '^.+\\.(ts|tsx|js|jsx)$': ['ts-jest', {
      tsconfig: 'tsconfig.json',
      useESM: true,
    }]
  },
  transformIgnorePatterns: [
    '/node_modules/(?!(@prisma|@clerk|superjson|@trpc)/)',
  ],
  extensionsToTreatAsEsm: ['.ts', '.tsx'],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'node', 'mjs'],
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.d.ts',
    '!src/**/__mocks__/**',
    '!src/**/__tests__/**',
    '!src/env.mjs',
    '!src/app/api/**',
    '!src/app/layout.tsx',
    // Server components / RSC wiring: exercised by the build and browser checks
    '!src/app/\\(game\\)/layout.tsx',
    '!src/app/\\(game\\)/GameGate.tsx',
    '!src/app/\\(game\\)/{mail,news,contnews,ranking,country,alliance,military}/page.tsx',
    '!src/trpc/server.ts',
    '!src/utils/trpc-provider.tsx',
    '!src/server/**',
    '!src/proxy.ts',
    '!src/components/features/**',
  ],
  coverageThreshold: {
    './src/app/(game)/construct/page.tsx': { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/app/(game)/energy/page.tsx': { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/app/(game)/page.tsx': { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/app/(game)/mail/_components/MailView.tsx': { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/app/(game)/military/_components/MilitaryView.tsx': { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/app/(game)/production/page.tsx': { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/app/(game)/resources/page.tsx': { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/app/(game)/spying/page.tsx': { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/components/ui/tables/FleetTable.tsx': { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/components/ui/tables/DataTable.tsx': { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/components/ui/tables/UnitsTable.tsx': { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/components/ui/tables/LandTable.tsx': { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/components/ui/tables/BDUTable.tsx': { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/components/ui/notifications/RenderIncoming.tsx': { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/components/common/Loader/LoadingSpinner.tsx': { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/components/common/Header/Information.tsx': { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/components/common/Header/constants/LINKS.ts': { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/components/common/Layout/Footer.tsx': { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/utils/hooks.ts': { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/utils/functions.tsx': { branches: 80, functions: 90, lines: 90, statements: 90 },
    './src/components/common/PageShell.tsx': { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/components/common/Button.tsx': { branches: 90, functions: 90, lines: 90, statements: 90 },
  },
};

module.exports = createJestConfig(customJestConfig);
