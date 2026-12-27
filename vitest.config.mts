import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig(({ mode }) => ({
  plugins: [tsconfigPaths()],
  test: {
    env: loadEnv(mode, process.cwd(), ""),
    unstubGlobals: true,
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "json-summary"],
      reportsDirectory: "./coverage",
      include: [
        "lib/skema.ts",
        "lib/otorisasi.ts",
        "lib/layanan/item.ts",
        "lib/eksternal/cuaca.ts",
        "app/dasbor/actions.ts",
      ],
      exclude: ["**/*.test.{ts,tsx}", "**/generated/**"],
      thresholds: { lines: 70, branches: 60 },
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: [
            "lib/**/*.test.ts",
            "app/**/*.test.ts",
            "tests/api/**/*.test.ts",
            "tests/aksi/**/*.test.ts",
            "tests/eksternal/**/*.test.ts",
            "tests/*.test.ts",
          ],
          fileParallelism: false,
        },
      },
      {
        extends: true,
        test: {
          name: "integrasi",
          environment: "node",
          include: ["tests/integrasi/**/*.test.ts"],
          setupFiles: ["./tests/setup-integrasi.ts"],
          fileParallelism: false,
        },
      },
    ],
  },
}));
