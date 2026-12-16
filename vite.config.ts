import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: process.env.VITE_BASE || "/",
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg"],
      manifest: {
        name: "Armário do Erik",
        short_name: "Armário",
        description: "Guarda-roupa inteligente com fotos, clima ao vivo, editor visual e sincronização em nuvem.",
        theme_color: "#274438",
        background_color: "#f6f3ec",
        display: "standalone",
        lang: "pt-BR",
        icons: [
          {
            src: "icon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any maskable",
          },
        ],
      },
    }),
  ],
});
