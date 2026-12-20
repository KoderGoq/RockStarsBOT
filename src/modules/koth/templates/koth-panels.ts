import {
  ContainerBuilder,
  type InteractionReplyOptions,
  MessageFlags,
  SeparatorBuilder,
  SeparatorSpacingSize,
  TextDisplayBuilder,
} from 'discord.js';
import type { DateTime } from 'luxon';
import { toDiscordTimestamp } from '../../../shared/utils/discord-timestamp.js';
import { formatRemainingTime } from '../../../shared/utils/time.js';
import { ALL_WEEKDAYS, KOTH_EMBED_COLORS } from '../domain/koth.constants.js';
import type { KothOccurrence, KothSlot, ReminderOffsetMinutes } from '../domain/koth.types.js';
import {
  describeDays,
  formatLocalTime,
  formatReminderOffsets,
  formatSlotTime,
  shortSlotName,
  slotIcon,
  WEEKDAY_SHORT_NAMES,
} from './koth-format.js';
import type { MessageContext } from './koth-messages.js';

/**
 * Paneles de `/koth horarios` y `/koth siguiente`, con el formato de componentes de Discord
 * (títulos grandes, separadores y barra de color lateral) en lugar de los embeds clásicos.
 * Los iconos se piden siempre a `context.icons`.
 */

/** Ancho mínimo de cada columna de la tabla semanal ("19:00"). */
const MIN_COLUMN_WIDTH = 5;
const DAY_LABEL_WIDTH = 5;
const COLUMN_GAP = '  ';
const NO_KOTH = '—';

export interface SchedulePanelData {
  /** KOTH configurados, en el orden en que se muestran. */
  readonly slots: readonly KothSlot[];
  /** Próxima ocurrencia de cada KOTH, en el mismo orden. */
  readonly nextOccurrencePerSlot: readonly KothOccurrence[];
  readonly reminderOffsetsMinutes: readonly ReminderOffsetMinutes[];
}

/** Respuesta de `/koth horarios`: una tarjeta por KOTH y la tabla de la semana. */
export function buildSchedulePanel(
  data: SchedulePanelData,
  context: MessageContext,
): InteractionReplyOptions {
  const { icons } = context;

  const header = [
    `# ${icons.get('calendar-days')} Horarios de KOTH`,
    `-# Boutcraft · hora oficial de España (${context.timezone})`,
  ].join('\n');

  const slotCards = data.nextOccurrencePerSlot.map(({ slot, startsAt }) =>
    [
      `### ${icons.get(slotIcon(slot))} ${slot.name}`,
      `${icons.get('clock')} **${formatSlotTime(slot)}** en España · ${toDiscordTimestamp(startsAt, 't')} en tu hora`,
      `${icons.get('calendar')} ${describeDays(slot.days)}`,
      `${icons.get('hourglass')} Próximo ${toDiscordTimestamp(startsAt, 'R')}`,
    ].join('\n'),
  );

  const week = [
    `**${icons.get('calendar-days')} Semana** · hora de España`,
    '```',
    ...buildWeekTable(data.slots),
    '```',
  ].join('\n');

  const footer =
    `-# ${icons.get('bell')} Avisos ${formatReminderOffsets(data.reminderOffsetsMinutes)} antes · ` +
    `${icons.get('globe')} IP \`${context.serverIp}\``;

  return buildPanel(KOTH_EMBED_COLORS.schedule, [header, ...slotCards, week, footer]);
}

/** Respuesta de `/koth siguiente`: el próximo KOTH en grande. */
export function buildNextKothPanel(
  occurrence: KothOccurrence,
  now: DateTime,
  context: MessageContext,
): InteractionReplyOptions {
  const { icons } = context;
  const { startsAt, slot } = occurrence;

  const hero = [
    `-# ${icons.get('swords')} PRÓXIMO KOTH`,
    `# ${icons.get(slotIcon(slot))} ${slot.name}`,
    `## ${icons.get('hourglass')} Empieza ${toDiscordTimestamp(startsAt, 'R')}`,
    `-# Faltaban ${formatRemainingTime(now, startsAt)} al consultarlo`,
  ].join('\n');

  const details = [
    `${icons.get('clock')} **${formatLocalTime(startsAt)}** en España · ${toDiscordTimestamp(startsAt, 't')} en tu hora`,
    `${icons.get('calendar')} ${toDiscordTimestamp(startsAt, 'D')}`,
    `${icons.get('globe')} IP \`${context.serverIp}\``,
  ].join('\n');

  const footer = `-# ${icons.get('calendar-days')} Usa \`/koth horarios\` para ver toda la semana`;

  return buildPanel(KOTH_EMBED_COLORS.next, [hero, details, footer]);
}

/** Tarjeta con barra de color y una línea divisoria entre cada bloque de texto. */
function buildPanel(accentColor: number, blocks: readonly string[]): InteractionReplyOptions {
  const container = new ContainerBuilder().setAccentColor(accentColor);

  blocks.forEach((block, index) => {
    if (index > 0) {
      container.addSeparatorComponents(
        new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small),
      );
    }
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(block));
  });

  return {
    components: [container],
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [] },
  };
}

/**
 * Tabla de lunes a domingo, como el cartel del servidor. Va en un bloque de código para que
 * las columnas queden alineadas (letra de ancho fijo):
 *
 *         TEMPLO  COLISEO
 *   LUN   19:00    22:00
 *   JUE   19:00      —
 */
function buildWeekTable(slots: readonly KothSlot[]): string[] {
  const columns = slots.map((slot) => {
    const header = shortSlotName(slot).toUpperCase();
    return { slot, header, width: Math.max(header.length, MIN_COLUMN_WIDTH) };
  });

  const headerRow =
    ' '.repeat(DAY_LABEL_WIDTH) +
    columns.map((column) => center(column.header, column.width)).join(COLUMN_GAP);

  const dayRows = ALL_WEEKDAYS.map(
    (day) =>
      WEEKDAY_SHORT_NAMES[day].padEnd(DAY_LABEL_WIDTH) +
      columns
        .map((column) =>
          center(
            column.slot.days.includes(day) ? formatSlotTime(column.slot) : NO_KOTH,
            column.width,
          ),
        )
        .join(COLUMN_GAP),
  );

  return [headerRow, ...dayRows].map((row) => row.trimEnd());
}

function center(text: string, width: number): string {
  const left = Math.floor((width - text.length) / 2);
  return text.padStart(text.length + left).padEnd(width);
}
