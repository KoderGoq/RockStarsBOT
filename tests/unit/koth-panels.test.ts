import { MessageFlags } from 'discord.js';
import { describe, expect, it } from 'vitest';
import {
  buildNextKothPanel,
  buildSchedulePanel,
} from '../../src/modules/koth/templates/koth-panels.js';
import { createMessageContext } from '../helpers/direct-messages.js';
import { createLoadedIconRegistry } from '../helpers/icons.js';
import { createRealScheduleTimeService, createTimeService, madrid } from '../helpers/time.js';

const icons = createLoadedIconRegistry();
const context = createMessageContext({ icons });
const UNICODE_EMOJI = /\p{Extended_Pictographic}/u;

interface SerializedPanel {
  flags: number;
  components: {
    accent_color?: number;
    components: { type: number; content?: string; divider?: boolean }[];
  }[];
}

/** El panel tal y como se envía a Discord. */
function serialize(panel: unknown): SerializedPanel {
  return JSON.parse(JSON.stringify(panel)) as SerializedPanel;
}

/** Textos del panel, en orden. */
function textsOf(panel: unknown): string[] {
  const [container] = serialize(panel).components;
  return (container?.components ?? [])
    .map((component) => component.content)
    .filter((content): content is string => content !== undefined);
}

/** Filas de la tabla semanal (el contenido del bloque de código). */
function weekTableOf(panel: unknown): string[] {
  const block = textsOf(panel).find((text) => text.includes('```')) ?? '';
  return block.split('```')[1]?.trim().split('\n') ?? [];
}

function schedulePanelFor(timeService = createTimeService(), now = madrid('2026-11-09T12:00')) {
  return buildSchedulePanel(
    {
      slots: timeService.slots,
      nextOccurrencePerSlot: timeService.getNextOccurrencePerSlot(now),
      reminderOffsetsMinutes: timeService.reminderOffsetsMinutes,
    },
    context,
  );
}

describe('panel de /koth horarios', () => {
  it('usa el formato de componentes de Discord, con barra de color y sin mencionar a nadie', () => {
    const panel = schedulePanelFor();
    const serialized = serialize(panel);

    expect(serialized.flags & MessageFlags.IsComponentsV2).toBe(MessageFlags.IsComponentsV2);
    expect(serialized.components[0]?.accent_color).toBeDefined();
    expect(panel.allowedMentions).toEqual({ parse: [] });
  });

  it('muestra una tarjeta por KOTH con su hora, sus días y cuándo es el próximo', () => {
    const timeService = createTimeService();
    const [first] = timeService.getNextOccurrencePerSlot(madrid('2026-11-09T12:00'));
    const texts = textsOf(schedulePanelFor(timeService)).join('\n');

    for (const name of ['KOTH 1', 'KOTH 2', 'KOTH 3']) expect(texts).toContain(name);
    expect(texts).toContain('**17:00** hora del servidor');
    expect(texts).toContain('Todos los días excepto sábado');
    expect(texts).toContain(`<t:${Math.floor(first!.startsAt.toSeconds())}:R>`);
    expect(texts).toContain(`<t:${Math.floor(first!.startsAt.toSeconds())}:t>`);
  });

  it('separa cada bloque con una línea divisoria', () => {
    const [container] = serialize(schedulePanelFor()).components;
    const separators = (container?.components ?? []).filter((c) => c.divider === true);
    const texts = textsOf(schedulePanelFor());

    expect(separators).toHaveLength(texts.length - 1);
  });

  it('incluye la tabla de la semana, de lunes a domingo, alineada en columnas', () => {
    const [header, ...days] = weekTableOf(schedulePanelFor());

    expect(header).toContain('1');
    expect(days.map((row) => row.slice(0, 3))).toEqual([
      'LUN',
      'MAR',
      'MIÉ',
      'JUE',
      'VIE',
      'SÁB',
      'DOM',
    ]);
    expect(days[0]).toContain('17:00');
    // Las horas de cada columna empiezan en la misma posición en todas las filas.
    const columnStarts = days.map((row) => row.indexOf('02:00'));
    expect(new Set(columnStarts).size).toBe(1);
  });

  it('marca con un guion los días en que no hay KOTH', () => {
    const saturday = weekTableOf(schedulePanelFor()).find((row) => row.startsWith('SÁB'));

    expect(saturday?.match(/—/g)).toHaveLength(2);
    expect(saturday).toContain('02:00');
  });

  it('con el calendario real, la tabla muestra Templo y Coliseo y el jueves sin Coliseo', () => {
    const [header, ...days] = weekTableOf(schedulePanelFor(createRealScheduleTimeService()));
    const thursday = days.find((row) => row.startsWith('JUE'));

    expect(header).toContain('TEMPLO');
    expect(header).toContain('COLISEO');
    expect(thursday).toContain('19:00');
    expect(thursday).toContain('—');
    expect(thursday).not.toContain('23:00');
  });

  it('indica los avisos automáticos y la IP', () => {
    const texts = textsOf(schedulePanelFor()).join('\n');

    expect(texts).toContain('1 h, 30 min y 10 min');
    expect(texts).toContain('`boutcraft.xyz`');
  });

  it('cabe holgadamente en el límite de texto de Discord (4000 caracteres)', () => {
    const total = textsOf(schedulePanelFor()).join('').length;

    expect(total).toBeLessThan(2_000);
  });
});

describe('panel de /koth siguiente', () => {
  const timeService = createTimeService();
  const occurrence = timeService.getNextOccurrence(madrid('2026-11-09T12:00'));
  const startUnix = Math.floor(occurrence.startsAt.toSeconds());
  const panel = buildNextKothPanel(occurrence, madrid('2026-11-09T14:45'), context);

  it('destaca el KOTH en grande y cuándo empieza', () => {
    const [hero] = textsOf(panel);

    expect(hero).toContain('# ');
    expect(hero).toContain('KOTH 1');
    expect(hero).toContain(`## ${icons.get('hourglass')} Empieza <t:${startUnix}:R>`);
    expect(hero).toContain('Faltaban 2 h 15 min');
  });

  it('incluye la hora del servidor, la hora local, la fecha y la IP', () => {
    const texts = textsOf(panel).join('\n');

    expect(texts).toContain('**17:00** hora del servidor');
    expect(texts).toContain(`<t:${startUnix}:t>`);
    expect(texts).toContain(`<t:${startUnix}:D>`);
    expect(texts).toContain('`boutcraft.xyz`');
  });

  it('usa el formato de componentes de Discord', () => {
    expect(serialize(panel).flags & MessageFlags.IsComponentsV2).toBe(MessageFlags.IsComponentsV2);
  });
});

describe('iconos en los paneles', () => {
  it('el Templo usa su propio icono y el Coliseo las espadas', () => {
    const real = createRealScheduleTimeService();
    const texts = textsOf(schedulePanelFor(real)).join('\n');

    expect(texts).toContain(`${icons.get('landmark')} KOTH Templo`);
    expect(texts).toContain(`${icons.get('swords')} KOTH Coliseo`);
  });

  it('ningún panel contiene emojis Unicode cuando los iconos están cargados', () => {
    const timeService = createTimeService();
    const next = timeService.getNextOccurrence(madrid('2026-11-09T12:00'));

    for (const panel of [
      schedulePanelFor(),
      schedulePanelFor(createRealScheduleTimeService()),
      buildNextKothPanel(next, madrid('2026-11-09T12:00'), context),
    ]) {
      expect(JSON.stringify(panel)).not.toMatch(UNICODE_EMOJI);
    }
  });
});
