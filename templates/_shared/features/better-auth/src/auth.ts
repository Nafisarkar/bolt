import { mkdirSync } from "node:fs";
import { betterAuth } from "better-auth";
import Database from "better-sqlite3";

mkdirSync("data", { recursive: true });

export const auth = betterAuth({
  database: new Database("data/auth.db"),
  emailAndPassword: { enabled: true },
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:__PORT__",
  trustedOrigins: [process.env.BETTER_AUTH_URL ?? "http://localhost:__PORT__"],
});
