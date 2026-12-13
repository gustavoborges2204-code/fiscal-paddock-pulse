import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { fileURLToPath } from "node:url";

// Bundle the server into one file: Nitro's per-library chunks formed a circular
// import and the published worker crashed at startup (__commonJSMin is not a function).
const nitro = {
  preset: "cloudflare-module",
  inlineDynamicImports: true,
  rollupConfig: { output: { inlineDynamicImports: true } },
};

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
  nitro,
  tanstackStart: {
    server: { entry: "server" },
  },
});
