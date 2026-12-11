import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  vite: {
    resolve: {
      alias: {
        // Absolute fileURLToPath(.../node_modules/...) breaks on the published Worker.
        "@radix-ui/react-compose-refs": "@radix-ui/react-compose-refs/dist/index.mjs",
      },
    },
    ssr: {
      resolve: {
        conditions: ["import", "module", "default"],
      },
    },
  },
  tanstackStart: {
    server: { entry: "server" },
  },
});
