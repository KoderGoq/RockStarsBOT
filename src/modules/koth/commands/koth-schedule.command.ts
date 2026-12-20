import type { SlashSubcommand } from '../../../shared/types/command.js';
import { buildSchedulePanel } from '../templates/koth-panels.js';
import type { KothCommandDependencies } from './koth-command.dependencies.js';

/** `/koth horarios`: muestra los horarios oficiales de KOTH. */
export function createKothScheduleSubcommand(deps: KothCommandDependencies): SlashSubcommand {
  return {
    name: 'horarios',
    description: 'Muestra los horarios oficiales de KOTH',
    async execute(interaction) {
      const { timeService } = deps;
      await interaction.reply(
        buildSchedulePanel(
          {
            slots: timeService.slots,
            nextOccurrencePerSlot: timeService.getNextOccurrencePerSlot(deps.clock.now()),
            reminderOffsetsMinutes: timeService.reminderOffsetsMinutes,
          },
          deps.messageContext,
        ),
      );
    },
  };
}
