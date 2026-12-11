import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  vite: {
    resolve: {
      alias: {
        "@radix-ui/react-compose-refs": fileURLToPath(
          new URL("./src/shims/radix-compose-refs.ts", import.meta.url),
        ),
      },
    },
  },
  tanstackStart: {
    server: { entry: "server" },
  },
});
