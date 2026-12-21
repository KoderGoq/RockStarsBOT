import { config as loadDotenv } from 'dotenv';
import { IANAZone } from 'luxon';
import { z } from 'zod';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

const discordSnowflake = (variable: string): z.ZodString =>
  z
    .string({ error: `${variable} es obligatorio` })
    .regex(/^\d{17,20}$/, `${variable} debe ser un ID de Discord válido (17-20 dígitos)`);

const envSchema = z.object({
  DISCORD_TOKEN: z.string({ error: 'DISCORD_TOKEN es obligatorio' }).min(1),
  DISCORD_CLIENT_ID: discordSnowflake('DISCORD_CLIENT_ID'),
  DISCORD_GUILD_ID: discordSnowflake('DISCORD_GUILD_ID'),
  DISCORD_CHANNEL_ID: discordSnowflake('DISCORD_CHANNEL_ID'),
  /** Canal de voz ("el call") al que se invita a conectarse en los MD. Opcional. */
  DISCORD_VOICE_CHANNEL_ID: discordSnowflake('DISCORD_VOICE_CHANNEL_ID').optional(),
  /**
   * Canal exclusivo para suscribirse a los MD de KOTH. Si se define, `/koth suscribirme` y
   * `/koth cancelar` solo funcionan ahí, y el panel con botones se publica en él. Opcional.
   */
  DISCORD_SUBSCRIPTION_CHANNEL_ID: discordSnowflake('DISCORD_SUBSCRIPTION_CHANNEL_ID').optional(),

  TIMEZONE: z
    .string()
    .refine((zone) => IANAZone.isValidZone(zone), {
      message: 'TIMEZONE debe ser una zona horaria IANA válida (p. ej. Europe/Madrid)',
    })
    // El servidor de Minecraft va en UTC+2 todo el año (no pasa al horario de invierno de
    // España). En las zonas `Etc/GMT` el signo va al revés: `Etc/GMT-2` es UTC+2.
    .default('Etc/GMT-2'),
  // No se llama SERVER_IP a propósito: muchos hosts reservan ese nombre y lo rellenan
  // con la IP interna del contenedor, que acabaría publicándose en los avisos.
  MINECRAFT_SERVER_IP: z.string().min(1).default('boutcraft.xyz'),

  DATABASE_PATH: z.string().min(1).default('./data/boutcraft.sqlite'),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
});

export type Env = z.infer<typeof envSchema>;

export class EnvValidationError extends Error {
  override readonly name = 'EnvValidationError';
}

/** Valida un conjunto de variables de entorno. Las variables vacías se tratan como ausentes. */
export function parseEnv(source: Readonly<Record<string, string | undefined>>): Env {
  const result = envSchema.safeParse(withoutEmptyValues(source));

  if (!result.success) {
    throw new EnvValidationError(
      `Variables de entorno inválidas:\n${z.prettifyError(result.error)}\n` +
        'Revisa tu archivo .env (puedes partir de .env.example).',
    );
  }

  return result.data;
}

/** Carga `.env` (si existe) y valida `process.env`. */
export function loadEnv(): Env {
  loadDotenv({ quiet: true });
  return parseEnv(process.env);
}

function withoutEmptyValues(
  source: Readonly<Record<string, string | undefined>>,
): Record<string, string> {
  const entries = Object.entries(source).filter(
    (entry): entry is [string, string] => entry[1] !== undefined && entry[1].trim() !== '',
  );
  return Object.fromEntries(entries.map(([key, value]) => [key, value.trim()]));
}
