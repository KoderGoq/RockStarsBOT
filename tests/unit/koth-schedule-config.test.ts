import { describe, expect, it } from 'vitest';
import type { KothOccurrence } from '../../src/modules/koth/domain/koth.types.js';
import { createRealScheduleTimeService, madrid } from '../helpers/time.js';

/**
 * El calendario REAL de Boutcraft en hora UTC+2 (comprobado en el juego el 21/12/2026; el cartel dice
 * 22:00 para el Coliseo, pero empieza una hora después):
 *
 *   Templo:  19:00 todos los días
 *   Coliseo: 23:00 todos los días menos el jueves
 *
 * Si los horarios cambian, esta es la prueba que hay que actualizar junto con `koth.config.ts`.
 */
const timeService = createRealScheduleTimeService();

/** Semana completa: lunes 14 a domingo 20 de diciembre de 2026. */
const week = { after: madrid('2026-12-13T23:59:59'), until: madrid('2026-12-20T23:59:59') };

function onWeekday(weekday: number): KothOccurrence[] {
  return timeService
    .getOccurrencesInRange(week)
    .filter((occurrence) => occurrence.startsAt.weekday === weekday);
}

function describeDay(weekday: number): string[] {
  return onWeekday(weekday).map(
    (occurrence) => `${occurrence.slot.name} ${occurrence.startsAt.toFormat('HH:mm')}`,
  );
}

describe('calendario real de KOTH', () => {
  it('el Templo se celebra a las 19:00 todos los días', () => {
    for (const weekday of [1, 2, 3, 4, 5, 6, 7]) {
      expect(describeDay(weekday)).toContain('KOTH Templo 19:00');
    }
  });

  it('el Coliseo se celebra a las 23:00 todos los días menos el jueves', () => {
    for (const weekday of [1, 2, 3, 5, 6, 7]) {
      expect(describeDay(weekday)).toContain('KOTH Coliseo 23:00');
    }
    expect(describeDay(4)).toEqual(['KOTH Templo 19:00']);
  });

  it('hay dos KOTH al día salvo el jueves, que solo hay uno, y ninguno de madrugada', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((weekday) => onWeekday(weekday).length)).toEqual([
      2, 2, 2, 1, 2, 2, 2,
    ]);
    const hours = timeService.getOccurrencesInRange(week).map((o) => o.startsAt.hour);
    expect(new Set(hours)).toEqual(new Set([19, 23]));
  });

  it('el jueves tras el Templo, el siguiente KOTH es el Templo del viernes', () => {
    const next = timeService.getNextOccurrence(madrid('2026-12-17T19:00:01'));

    expect(next.slot.name).toBe('KOTH Templo');
    expect(next.startsAt.toISO()).toBe('2026-12-18T19:00:00.000+02:00');
  });

  it('el domingo por la noche, tras el Coliseo, sigue el Templo del lunes', () => {
    const next = timeService.getNextOccurrence(madrid('2026-12-20T23:00:01'));

    expect(next.startsAt.toISO()).toBe('2026-12-21T19:00:00.000+02:00');
  });

  it('los avisos del Coliseo son a las 22:00, 22:30 y 22:50', () => {
    const coliseo = timeService.getNextOccurrence(madrid('2026-12-20T20:00'));
    const reminders = timeService.getReminders(coliseo);

    expect(coliseo.slot.name).toBe('KOTH Coliseo');
    expect(reminders.map((reminder) => reminder.firesAt.toFormat('HH:mm'))).toEqual([
      '22:00',
      '22:30',
      '22:50',
    ]);
  });

  it('los avisos del Templo son a las 18:00, 18:30 y 18:50', () => {
    const templo = timeService.getNextOccurrence(madrid('2026-12-20T12:00'));

    expect(templo.slot.name).toBe('KOTH Templo');
    expect(
      timeService.getReminders(templo).map((reminder) => reminder.firesAt.toFormat('HH:mm')),
    ).toEqual(['18:00', '18:30', '18:50']);
  });

  it('en invierno el servidor sigue en UTC+2: el Templo es a las 11:00 de México', () => {
    const templo = timeService.getNextOccurrence(madrid('2026-12-21T12:00'));

    expect(templo.startsAt.setZone('America/Mexico_City').toFormat('HH:mm')).toBe('11:00');
    expect(templo.startsAt.setZone('Europe/Madrid').toFormat('HH:mm')).toBe('18:00');
  });

  it('el Coliseo es a las 15:00 de México, cuatro horas después del Templo', () => {
    const coliseo = timeService.getNextOccurrence(madrid('2026-12-21T19:00'));

    expect(coliseo.slot.name).toBe('KOTH Coliseo');
    expect(coliseo.startsAt.setZone('America/Mexico_City').toFormat('HH:mm')).toBe('15:00');
  });

  it('en verano también va en UTC+2', () => {
    const templo = timeService.getNextOccurrence(madrid('2026-07-01T12:00'));

    expect(templo.startsAt.toISO()).toBe('2026-07-01T19:00:00.000+02:00');
    expect(templo.startsAt.toUTC().toISO()).toBe('2026-07-01T17:00:00.000Z');
  });

  it('el id de cada KOTH se mantiene estable (forma parte de las claves de SQLite)', () => {
    expect(timeService.slots.map((slot) => slot.id)).toEqual(['koth-1', 'koth-2']);
  });
});
