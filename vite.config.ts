import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  vite: {
    resolve: {
      alias: {
        "@radix-ui/react-compose-refs": "@radix-ui/react-compose-refs/dist/index.mjs",
      },
    },
  },
  tanstackStart: {
    server: { entry: "server" },
  },
});
