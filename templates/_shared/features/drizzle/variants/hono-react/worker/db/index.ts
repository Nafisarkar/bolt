import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema.ts";

/** The D1 binding type, derived without relying on Workers globals. */
export type D1 = Parameters<typeof drizzle>[0];

export function createDb(d1: D1) {
  return drizzle(d1, { schema });
}

export { schema };
