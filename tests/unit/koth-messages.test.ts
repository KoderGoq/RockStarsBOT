import { MessageFlags } from 'discord.js';
import { describe, expect, it } from 'vitest';
import { KOTH_EMBED_COLORS } from '../../src/modules/koth/domain/koth.constants.js';
import {
  buildNoPermissionMessage,
  buildReminderMessage,
  buildReminderNotConfiguredMessage,
  buildTestFailedMessage,
  buildTestPublishedMessage,
  buildTestReminderMessage,
  type MessageContext,
} from '../../src/modules/koth/templates/koth-messages.js';
import { createMessageContext } from '../helpers/direct-messages.js';
import { createLoadedIconRegistry } from '../helpers/icons.js';
import { createTimeService, madrid } from '../helpers/time.js';

const timeService = createTimeService();
const icons = createLoadedIconRegistry();
const context: MessageContext = createMessageContext({ mentionEveryone: true, icons });
const contextWithoutMentions: MessageContext = { ...context, mentionEveryone: false };
/** Cualquier emoji Unicode (⚔️, 🔥, ✅...). Los emojis personalizados `<:x:1>` no lo cumplen. */
const UNICODE_EMOJI = /\p{Extended_Pictographic}/u;
const occurrence = timeService.getNextOccurrence(madrid('2026-11-09T12:00'));
const startUnix = Math.floor(occurrence.startsAt.toSeconds());
const reminders = timeService.getReminders(occurrence);
const [reminder60] = reminders;

interface SerializedMessage {
  flags: number;
  components: { accent_color?: number; components: { content?: string }[] }[];
  allowedMentions?: unknown;
}

/** El mensaje tal y como se envía a Discord. */
function serialize(message: unknown): SerializedMessage {
  return JSON.parse(JSON.stringify(message)) as SerializedMessage;
}

/** Todo el texto del aviso, bloque a bloque. */
function textOf(message: unknown): string {
  const [container] = serialize(message).components;
  return (container?.components ?? [])
    .map((component) => component.content)
    .filter((content): content is string => content !== undefined)
    .join('\n');
}

describe('avisos automáticos del canal', () => {
  it('usan la misma tarjeta que los paneles (formato de componentes de Discord)', () => {
    const message = serialize(buildReminderMessage(reminder60!, context));

    expect(message.flags & MessageFlags.IsComponentsV2).toBe(MessageFlags.IsComponentsV2);
    expect(message.components).toHaveLength(1);
  });

  it('la barra lateral cambia de color según la urgencia: amarillo, naranja y rojo', () => {
    const colors = reminders.map(
      (reminder) => serialize(buildReminderMessage(reminder, context)).components[0]?.accent_color,
    );

    expect(colors).toEqual([
      KOTH_EMBED_COLORS.reminder60,
      KOTH_EMBED_COLORS.reminder30,
      KOTH_EMBED_COLORS.reminder10,
    ]);
  });

  it('muestran el KOTH en grande con la etiqueta de cuánto falta', () => {
    const texts = reminders.map((reminder) => textOf(buildReminderMessage(reminder, context)));

    expect(texts[0]).toContain('AVISO DE KOTH · FALTA 1 HORA');
    expect(texts[1]).toContain('AVISO DE KOTH · FALTAN 30 MINUTOS');
    expect(texts[2]).toContain('AVISO DE KOTH · FALTAN 10 MINUTOS');
    for (const text of texts) expect(text).toMatch(/^# .+ KOTH 1$/m);
  });

  it('conservan los textos personalizados de cada aviso', () => {
    const texts = reminders.map((reminder) => textOf(buildReminderMessage(reminder, context)));

    expect(texts[0]).toContain('Vayanse Conectado malditos lambe wesos.');
    expect(texts[1]).toContain('Vengan a darle yupi a la negra de Staylux');
    expect(texts[2]).toContain('¡Última llamada!');
    expect(new Set(texts).size).toBe(3);
  });

  it('usan el timestamp del inicio del KOTH, no del envío', () => {
    const text = textOf(buildReminderMessage(reminder60!, context));

    expect(text).toContain(`<t:${startUnix}:F>`);
    expect(text).toContain(`<t:${startUnix}:R>`);
    expect(text).toContain(`<t:${startUnix}:t>`);
    expect(text).not.toContain(`<t:${Math.floor(reminder60!.firesAt.toSeconds())}`);
  });

  it('incluyen la hora del servidor y la IP', () => {
    const text = textOf(buildReminderMessage(reminder60!, context));

    expect(text).toContain('**17:00** hora del servidor');
    expect(text).toContain('`boutcraft.xyz`');
  });

  it('invitan a suscribirse a los MD si hay canal de suscripción', () => {
    const withChannel = createMessageContext({
      icons,
      subscriptionChannelId: '1578884888533274764',
    });

    expect(textOf(buildReminderMessage(reminder60!, withChannel))).toContain(
      'Suscríbete en <#1578884888533274764>',
    );
    expect(textOf(buildReminderMessage(reminder60!, contextWithoutMentions))).toContain(
      '/koth horarios',
    );
  });

  it('con mentionEveryone terminan con @everyone y @here y permiten notificarlos', () => {
    for (const reminder of reminders) {
      const message = buildReminderMessage(reminder, context);

      expect(textOf(message).endsWith('@everyone @here')).toBe(true);
      expect(message.allowedMentions).toEqual({ parse: ['everyone'] });
    }
  });

  it('sin mentionEveryone no mencionan a nadie', () => {
    const message = buildReminderMessage(reminder60!, contextWithoutMentions);

    expect(textOf(message)).not.toMatch(/@everyone|@here/);
    expect(message.allowedMentions).toEqual({ parse: [] });
  });
});

describe('mensaje de prueba', () => {
  it('se identifica como prueba y conserva el aspecto del aviso real', () => {
    const real = serialize(buildReminderMessage(reminder60!, contextWithoutMentions));
    const test = serialize(buildTestReminderMessage(reminder60!, contextWithoutMentions));
    const text = textOf(test);

    expect(text).toContain('MENSAJE DE PRUEBA');
    expect(text).toContain('FALTA 1 HORA');
    expect(text).toContain(`<t:${startUnix}:R>`);
    expect(test.components[0]?.accent_color).toBe(real.components[0]?.accent_color);
  });

  it('muestra las menciones como código y no notifica a nadie', () => {
    const message = buildTestReminderMessage(reminder60!, context);

    expect(textOf(message)).toContain('`@everyone @here`');
    expect(textOf(message)).not.toMatch(/(^|[^`])@everyone/);
    expect(message.allowedMentions).toEqual({ parse: [] });
  });
});

describe('iconos de Lucide en los avisos', () => {
  it('cada antelación tiene su icono en la etiqueta', () => {
    const [first, second, third] = reminders.map((reminder) =>
      textOf(buildReminderMessage(reminder, context)),
    );

    expect(first).toContain(`-# ${icons.get('swords')} AVISO DE KOTH`);
    expect(second).toContain(`-# ${icons.get('shield')} AVISO DE KOTH`);
    expect(third).toContain(`-# ${icons.get('flame')} AVISO DE KOTH`);
    expect(icons.get('swords')).toMatch(/^<:lc_swords:\d+>$/);
  });

  it('ningún aviso ni respuesta contiene emojis Unicode cuando los iconos están cargados', () => {
    const texts = [
      ...reminders.map((reminder) => JSON.stringify(buildReminderMessage(reminder, context))),
      JSON.stringify(buildReminderMessage(reminder60!, contextWithoutMentions)),
      JSON.stringify(buildTestReminderMessage(reminder60!, context)),
      buildNoPermissionMessage(icons),
      buildReminderNotConfiguredMessage(45, icons),
      buildTestFailedMessage('123', 'Missing Access', icons),
      buildTestPublishedMessage(60, '123', icons),
    ];

    for (const text of texts) expect(text).not.toMatch(UNICODE_EMOJI);
  });
});
