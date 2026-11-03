import { defineConfig } from "@playwright/test";
import seo from "./playwright.seo.config";

export default defineConfig({ ...seo, testDir: "./tests/analytics", workers: 1 });
