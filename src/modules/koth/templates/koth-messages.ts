import type { MessageCreateOptions } from 'discord.js';
import type { IconName } from '../../../shared/icons/icon-catalog.js';
import type { IconResolver } from '../../../shared/icons/icon-registry.js';
import { toDiscordTimestamp } from '../../../shared/utils/discord-timestamp.js';
import { KOTH_EMBED_COLORS } from '../domain/koth.constants.js';
import type { KothReminder, ReminderOffsetMinutes } from '../domain/koth.types.js';
import { formatLocalTime, slotIcon } from './koth-format.js';
import { buildPanelPayload } from './panel-builder.js';

/**
 * Templates de los avisos del canal y de `/koth prueba`. Los paneles de `/koth horarios` y
 * `/koth siguiente` están en `koth-panels.ts`, y los mensajes privados y la suscripción en
 * `koth-dm-messages.ts`. Avisos y paneles comparten la misma tarjeta (`panel-builder.ts`).
 *
 * Los iconos son iconos de Lucide (ver `shared/icons/icon-catalog.ts`) y se
 * obtienen siempre a través de `context.icons`, nunca como emojis literales.
 */

export interface MessageContext {
  readonly serverIp: string;
  /** Añade "@everyone @here" al final de los avisos y permite que notifiquen. */
  readonly mentionEveryone: boolean;
  readonly timezone: string;
  readonly icons: IconResolver;
  /** Canal de voz ("el call") al que se invita a conectarse en los MD; `null` si no se ha configurado. */
  readonly voiceChannelId: string | null;
  /** Canal exclusivo de suscripción; `null` si no se ha configurado (entonces no hay restricción). */
  readonly subscriptionChannelId: string | null;
}

interface ReminderTemplate {
  /** Icono de la etiqueta superior del aviso. */
  readonly icon: IconName;
  /** Etiqueta pequeña sobre el nombre del KOTH, p. ej. "FALTA 1 HORA". */
  readonly label: string;
  /** Frase destacada bajo el nombre del KOTH. */
  readonly headline: string;
  readonly callToAction: string;
  /** Color de la barra lateral: más cálido cuanto más cerca está el KOTH. */
  readonly color: number;
}

/**
 * Un template por cada antelación. El tipo `Record` obliga a crear el template
 * de cualquier nueva antelación que se añada a `ReminderOffsetMinutes`.
 */
const REMINDER_TEMPLATES: Record<ReminderOffsetMinutes, ReminderTemplate> = {
  60: {
    icon: 'swords',
    label: 'FALTA 1 HORA',
    headline: '¡En Boutcraft dentro de 1 hora!',
    callToAction: 'Vayanse Conectado malditos lambe wesos.',
    color: KOTH_EMBED_COLORS.reminder60,
  },
  30: {
    icon: 'shield',
    label: 'FALTAN 30 MINUTOS',
    headline: '¡En Boutcraft dentro de 30 minutos!',
    callToAction: 'Vengan a darle yupi a la negra de Staylux',
    color: KOTH_EMBED_COLORS.reminder30,
  },
  10: {
    icon: 'flame',
    label: 'FALTAN 10 MINUTOS',
    headline: '¡Empieza en 10 minutos!',
    callToAction: '¡Última llamada! Conectense malditos vecenos y marroquies de kagada.',
    color: KOTH_EMBED_COLORS.reminder10,
  },
};

const EVERYONE_MENTIONS = '@everyone @here';

/** Aviso automático publicado en el canal de anuncios. */
export function buildReminderMessage(
  reminder: KothReminder,
  context: MessageContext,
): MessageCreateOptions {
  const { color } = REMINDER_TEMPLATES[reminder.offsetMinutes];
  const blocks = buildReminderBlocks(reminder, context);

  if (!context.mentionEveryone) {
    return { ...buildPanelPayload(color, blocks), allowedMentions: { parse: [] } };
  }

  return {
    ...buildPanelPayload(color, [...blocks, EVERYONE_MENTIONS]),
    // Solo se permite notificar a @everyone/@here; cualquier otra mención sigue bloqueada.
    allowedMentions: { parse: ['everyone'] },
  };
}

/**
 * Igual que un aviso real, pero con una etiqueta que lo identifica como prueba.
 * Las menciones se muestran como texto (en código) y NO notifican a nadie.
 */
export function buildTestReminderMessage(
  reminder: KothReminder,
  context: MessageContext,
): MessageCreateOptions {
  const { icons } = context;
  const { color } = REMINDER_TEMPLATES[reminder.offsetMinutes];
  const [hero = '', ...rest] = buildReminderBlocks(reminder, context);

  const blocks = [
    `-# ${icons.get('flask-conical')} MENSAJE DE PRUEBA — así se verá un aviso real (no es un evento)\n${hero}`,
    ...rest,
  ];
  if (context.mentionEveryone) {
    blocks.push(
      `-# ${icons.get('bell')} En un aviso real, aquí se mencionaría a todos: \`${EVERYONE_MENTIONS}\``,
    );
  }

  return { ...buildPanelPayload(color, blocks), allowedMentions: { parse: [] } };
}

/**
 * Bloques del aviso: cabecera con el KOTH en grande, datos del evento y un pie que invita a
 * suscribirse a los MD (o a ver la semana completa si no hay canal de suscripción).
 */
function buildReminderBlocks(reminder: KothReminder, context: MessageContext): string[] {
  const { icons } = context;
  const template = REMINDER_TEMPLATES[reminder.offsetMinutes];
  const { startsAt, slot } = reminder.occurrence;

  const hero = [
    `-# ${icons.get(template.icon)} AVISO DE KOTH · ${template.label}`,
    `# ${icons.get(slotIcon(slot))} ${slot.name}`,
    `### ${template.headline}`,
    template.callToAction,
  ].join('\n');

  const details = [
    `${icons.get('hourglass')} **Empieza** ${toDiscordTimestamp(startsAt, 'R')}`,
    `${icons.get('clock')} **${formatLocalTime(startsAt)}** hora del servidor · ${toDiscordTimestamp(startsAt, 't')} en tu hora`,
    `${icons.get('calendar')} ${toDiscordTimestamp(startsAt, 'F')}`,
    `${icons.get('globe')} IP \`${context.serverIp}\``,
  ].join('\n');

  const footer =
    context.subscriptionChannelId === null
      ? `-# ${icons.get('calendar-days')} Usa \`/koth horarios\` para ver toda la semana`
      : `-# ${icons.get('bell')} ¿Quieres estos avisos por MD? Suscríbete en <#${context.subscriptionChannelId}>`;

  return [hero, details, footer];
}

/** Respuestas de `/koth prueba`. */

export function buildNoPermissionMessage(icons: IconResolver): string {
  return `${icons.get('ban')} Solo quien tenga el permiso **Gestionar servidor** puede usar este comando.`;
}

export function buildReminderNotConfiguredMessage(
  offsetMinutes: number,
  icons: IconResolver,
): string {
  return `${icons.get('circle-x')} No hay un aviso configurado de ${offsetMinutes} minutos.`;
}

export function buildTestFailedMessage(
  channelId: string,
  reason: string,
  icons: IconResolver,
): string {
  return (
    `${icons.get('circle-x')} No pude publicar en <#${channelId}>: ${reason}\n` +
    'Revisa que el bot tenga **Ver canal**, **Enviar mensajes** e **Insertar enlaces** en ese canal.'
  );
}

export function buildTestPublishedMessage(
  offsetMinutes: number,
  channelId: string,
  icons: IconResolver,
): string {
  return `${icons.get('circle-check')} Mensaje de prueba (aviso de ${offsetMinutes} min) publicado en <#${channelId}>.`;
}
