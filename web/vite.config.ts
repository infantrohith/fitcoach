import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// host:true lets your phone open the dev server via the laptop's Wi-Fi IP.
export default defineConfig({ plugins: [react()], server: { host: true, port: 5173 } });
