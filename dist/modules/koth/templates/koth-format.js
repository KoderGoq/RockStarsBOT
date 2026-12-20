import { joinWithAnd } from '../../../shared/utils/text.js';
import { formatHourMinute, formatMinutes } from '../../../shared/utils/time.js';
import { ALL_WEEKDAYS } from '../domain/koth.constants.js';
/** Utilidades de formato compartidas por los avisos y los paneles de KOTH. */
export function formatLocalTime(date) {
    return date.toFormat('HH:mm');
}
export function formatSlotTime(slot) {
    return formatHourMinute(slot.hour, slot.minute);
}
/** [60, 30, 10] → "1 h, 30 min y 10 min" */
export function formatReminderOffsets(offsets) {
    return joinWithAnd([...offsets].sort((a, b) => b - a).map(formatMinutes));
}
const WEEKDAY_NAMES = {
    1: 'lunes',
    2: 'martes',
    3: 'miércoles',
    4: 'jueves',
    5: 'viernes',
    6: 'sábado',
    7: 'domingo',
};
export const WEEKDAY_SHORT_NAMES = {
    1: 'LUN',
    2: 'MAR',
    3: 'MIÉ',
    4: 'JUE',
    5: 'VIE',
    6: 'SÁB',
    7: 'DOM',
};
/** Todos → "Todos los días" · casi todos → "Todos los días excepto jueves" · pocos → "lunes y jueves". */
export function describeDays(days) {
    const missing = ALL_WEEKDAYS.filter((day) => !days.includes(day));
    if (missing.length === 0)
        return 'Todos los días';
    if (missing.length <= 3) {
        return `Todos los días excepto ${joinWithAnd(missing.map((day) => WEEKDAY_NAMES[day]))}`;
    }
    return joinWithAnd(ALL_WEEKDAYS.filter((day) => days.includes(day)).map((day) => WEEKDAY_NAMES[day]));
}
/** "KOTH Templo" → "Templo". */
export function shortSlotName(slot) {
    const short = slot.name.replace(/^KOTH\s+/i, '').trim();
    return short.length > 0 ? short : slot.name;
}
/** Icono de cada KOTH en los paneles. Los que no aparecen aquí usan las espadas. */
const SLOT_ICONS = {
    'koth-1': 'landmark', // Templo
    'koth-2': 'swords', // Coliseo
};
export function slotIcon(slot) {
    return SLOT_ICONS[slot.id] ?? 'swords';
}
//# sourceMappingURL=koth-format.js.map