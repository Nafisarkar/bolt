import { mkdirSync } from "node:fs";
import { betterAuth } from "better-auth";
import Database from "better-sqlite3";

mkdirSync("data", { recursive: true });

const baseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:__PORT__";
const corsOrigins = (process.env.CORS_ORIGIN ?? "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter((origin) => origin && origin !== "*");

export const auth = betterAuth({
  database: new Database("data/auth.db"),
  emailAndPassword: { enabled: true },
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL,
  trustedOrigins: [...new Set([baseURL, ...corsOrigins])],
});
