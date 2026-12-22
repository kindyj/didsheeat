import { z } from 'zod';

const settingsSchema = z.object({
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(0).max(65535).default(3000),
  DATABASE_PATH: z.string().min(1).default('data/didsheeat.db'),
});

/** Reads the settings `.env.example` lists, and throws naming any that is not usable. */
export function parseSettings(environment: Record<string, string | undefined>) {
  const { HOST, PORT, DATABASE_PATH } = settingsSchema.parse(environment);
  return { host: HOST, port: PORT, database_path: DATABASE_PATH };
}
