import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  preview: {
    realtime: {
      allowedOrigins: [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "https://protrack-dusky.vercel.app",
      ],
    },
  },
  auth: true,
  functions: {
    hello: { name: "Hello World", source: "./hello.ts" },
    protrackapi: {
      name: "LaunchTrack API",
      source: "./functions/api.ts",
      env: {
        NEON_REALTIME_SECRET: {
          value: process.env.NEON_REALTIME_SECRET,
          required: true,
        },
      },
    },
  },
  branch: (branch) => {
    if (branch.isDefault) {
      return {};
    }
    if (!branch.exists) {
      return { ttl: "7d" };
    }
    return {};
  },
});
