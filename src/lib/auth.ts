import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins/two-factor";
import { Pool } from "pg";
import { sendMail } from "./mail";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 4,
});

export const auth = betterAuth({
  database: pool,
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  trustedOrigins: async (request) => {
    const origins = [process.env.BETTER_AUTH_URL, process.env.APP_BASE_URL]
      .filter((value): value is string => Boolean(value))
      .map((value) => value.replace(/\/$/, ""));
    if (process.env.APP_ENV !== "production") {
      origins.push("http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:3010", "http://127.0.0.1:3010");
      if (request) {
        const origin = request.headers.get("origin");
        if (origin) {
          try {
            const url = new URL(origin);
            if (url.hostname === "localhost" || url.hostname === "127.0.0.1") origins.push(origin);
          } catch {
            // Ignore malformed origin headers.
          }
        }
      }
    }
    if (process.env.VERCEL_URL) origins.push(`https://${process.env.VERCEL_URL}`);
    return origins;
  },
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    sendResetPassword: async ({ user, url }) => {
      const sent = await sendMail(user.email, "Password reset", url);
      if (!sent && process.env.APP_ENV !== "production") {
        console.info("Password reset link issued for local delivery.");
      }
    },
  },
  session: {
    cookieCache: { enabled: true, maxAge: 60 },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 30,
  },
  plugins: [twoFactor({ issuer: "Practice records" }), nextCookies()],
});
