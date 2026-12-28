import type { NextConfig } from "next";

// Appen blir vanliga filer som kan ligga på GitHub Pages. All data går direkt till Supabase.
const config: NextConfig = {
  output: "export",
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  devIndicators: false,
};
export default config;
