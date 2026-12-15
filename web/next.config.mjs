import { fileURLToPath } from "node:url";
// The one .env lives at the project root (one level up), shared with the keeper.
// Only server code reads it; nothing here is exposed to the browser except NEXT_PUBLIC_* values.
try {
  process.loadEnvFile(new URL("../.env", import.meta.url));
} catch {
  // No .env: the app runs from cached demo data (DEMO_MODE=cached).
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  devIndicators: false, // keeps the dev badge out of screenshots
  // The repo root has its own package-lock.json (program tests); the web app is this folder.
  outputFileTracingRoot: fileURLToPath(new URL(".", import.meta.url)),
  // The sample wallet's files are read with a runtime path, so tracing must be told to bundle them.
  outputFileTracingIncludes: { "/api/**": ["./data/demo/**"] },
};

export default nextConfig;
