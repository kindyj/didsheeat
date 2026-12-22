import { z } from 'zod';

const PORT_RULE = 'PORT must be a whole number, 0 to 65535';

const settingsSchema = z.object({
  HOST: z.string().min(1).default('127.0.0.1'),
  // Checked as text first: Number('') is 0, which would listen on a random port.
  PORT: z
    .string()
    .regex(/^\d+$/, PORT_RULE)
    .transform(Number)
    .pipe(z.number().max(65535, PORT_RULE))
    .default(3000),
  DATABASE_PATH: z.string().min(1).default('data/didsheeat.db'),
});

/** Reads the settings `.env.example` lists, and throws naming any that is not usable. */
export function parseSettings(environment: Record<string, string | undefined>) {
  const parsed = settingsSchema.safeParse(environment);
  if (!parsed.success) throw new Error(`Settings: ${z.prettifyError(parsed.error)}`);
  const { HOST, PORT, DATABASE_PATH } = parsed.data;
  return { host: HOST, port: PORT, database_path: DATABASE_PATH };
}
