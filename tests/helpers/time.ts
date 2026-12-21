import { DateTime } from 'luxon';
import { kothConfig } from '../../src/config/koth.config.js';
import { KothTimeService } from '../../src/modules/koth/services/koth-time.service.js';
import type { Clock } from '../../src/shared/types/clock.js';

export const MADRID = 'Europe/Madrid';

/** Fecha en hora local de Madrid, p. ej. `madrid('2026-11-09T16:00')`. */
export function madrid(isoLocal: string): DateTime {
  const date = DateTime.fromISO(isoLocal, { zone: MADRID });
  if (!date.isValid) throw new Error(`Fecha de prueba inválida: ${isoLocal}`);
  return date;
}

export function utc(iso: string): DateTime {
  const date = DateTime.fromISO(iso, { zone: 'utc' });
  if (!date.isValid) throw new Error(`Fecha de prueba inválida: ${iso}`);
  return date;
}

/**
 * Calendario de PRUEBA, independiente del real: tres KOTH al día (17:00, 22:00 y 02:00), y
 * los sábados solo el de las 02:00. Las pruebas del scheduler, los MD y el cálculo de fechas
 * (cambios de hora, medianoche, reinicios...) usan este calendario para que no se rompan
 * cada vez que cambian los horarios reales del servidor. El calendario real se comprueba
 * aparte, en `koth-schedule-config.test.ts`.
 */
const TEST_SLOTS = [
  { id: 'koth-1', name: 'KOTH 1', hour: 17, minute: 0, days: [1, 2, 3, 4, 5, 7] },
  { id: 'koth-2', name: 'KOTH 2', hour: 22, minute: 0, days: [1, 2, 3, 4, 5, 7] },
  { id: 'koth-3', name: 'KOTH 3', hour: 2, minute: 0, days: [1, 2, 3, 4, 5, 6, 7] },
] as const;

export function createTimeService(): KothTimeService {
  return new KothTimeService({
    timezone: MADRID,
    slots: TEST_SLOTS,
    reminderOffsetsMinutes: kothConfig.reminderOffsetsMinutes,
  });
}

/** Zona real del servidor de Minecraft: UTC+2 todo el año. */
export const SERVER_ZONE = 'Etc/GMT-2';

/** Servicio de tiempo con el calendario REAL del servidor (el de `koth.config.ts`). */
export function createRealScheduleTimeService(): KothTimeService {
  return new KothTimeService({
    timezone: SERVER_ZONE,
    slots: kothConfig.slots,
    reminderOffsetsMinutes: kothConfig.reminderOffsetsMinutes,
  });
}

/** Reloj controlable manualmente para las pruebas. */
export class FakeClock implements Clock {
  constructor(private current: DateTime) {}

  now(): DateTime {
    return this.current;
  }

  set(date: DateTime): void {
    this.current = date;
  }

  advance(duration: { minutes?: number; seconds?: number }): void {
    this.current = this.current.plus(duration);
  }
}
