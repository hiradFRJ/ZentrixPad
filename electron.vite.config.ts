import { resolve } from "node:path";
import { defineConfig, externalizeDepsPlugin } from "electron-vite";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const microsoftClientId =
    env.MICROSOFT_CLIENT_ID || process.env.MICROSOFT_CLIENT_ID || "";

  return {
    main: {
      plugins: [externalizeDepsPlugin()],
      define: {
        "process.env.MICROSOFT_CLIENT_ID": JSON.stringify(microsoftClientId)
      }
    },
    preload: {
      plugins: [externalizeDepsPlugin()],
      build: {
        lib: {
          entry: resolve("src/preload/index.ts"),
          formats: ["cjs"]
        },
        rollupOptions: {
          output: {
            format: "cjs",
            entryFileNames: "[name].cjs"
          }
        }
      }
    },
    renderer: {
      resolve: {
        alias: {
          "@renderer": resolve("src/renderer/src"),
          "@shared": resolve("src/shared")
        }
      },
      plugins: [react()]
    }
  };
});
