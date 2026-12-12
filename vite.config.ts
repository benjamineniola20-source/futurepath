import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => ({
  base: process.env.VERCEL ? "/" : mode === "capacitor" ? "./" : "/futurepath/",
  plugins: [react()],
}));
