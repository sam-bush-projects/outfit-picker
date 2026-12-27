import { defineConfig } from "vite";
import { offline } from "./offline.js";

export default defineConfig({ plugins: [offline()] });
