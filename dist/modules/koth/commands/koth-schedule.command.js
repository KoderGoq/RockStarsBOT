import { buildSchedulePanel } from '../templates/koth-panels.js';
/** `/koth horarios`: muestra los horarios oficiales de KOTH. */
export function createKothScheduleSubcommand(deps) {
    return {
        name: 'horarios',
        description: 'Muestra los horarios oficiales de KOTH',
        async execute(interaction) {
            const { timeService } = deps;
            await interaction.reply(buildSchedulePanel({
                slots: timeService.slots,
                nextOccurrencePerSlot: timeService.getNextOccurrencePerSlot(deps.clock.now()),
                reminderOffsetsMinutes: timeService.reminderOffsetsMinutes,
            }, deps.messageContext));
        },
    };
}
//# sourceMappingURL=koth-schedule.command.js.map