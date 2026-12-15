import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import type { VerificationConfig } from '../../../config/verification.config.js';
import type { IconResolver } from '../../../shared/icons/icon-registry.js';
import type { SlashCommand } from '../../../shared/types/command.js';
import type { VerificationService } from '../services/verification.service.js';
import {
  buildVerifiedEmbed,
  buildVerifyForbiddenReply,
  buildVerifyReply,
} from '../templates/verification-messages.js';

const COMMAND_NAME = 'verificar';
const USER_OPTION = 'usuario';
const ROLE_OPTION = 'rol';

export interface VerifyCommandDependencies {
  readonly config: VerificationConfig;
  readonly service: VerificationService;
  readonly icons: IconResolver;
}

/** `/verificar usuario rol`: solo para quien tenga "Gestionar roles". */
export function createVerifyCommand(deps: VerifyCommandDependencies): SlashCommand {
  const { config, service, icons } = deps;

  const builder = new SlashCommandBuilder()
    .setName(COMMAND_NAME)
    .setDescription('Verifica a un miembro dándole su rol (solo staff)')
    // Discord oculta el comando a quien no tenga el permiso; además se comprueba al ejecutarlo.
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addUserOption((option) =>
      option.setName(USER_OPTION).setDescription('Miembro a verificar').setRequired(true),
    )
    .addStringOption((option) =>
      option
        .setName(ROLE_OPTION)
        .setDescription('Rol que se le asigna')
        .setRequired(true)
        .addChoices(...config.roles.map((role) => ({ name: role.label, value: role.key }))),
    );

  return {
    data: builder.toJSON(),
    async execute(interaction) {
      if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageRoles) !== true) {
        await interaction.reply({
          content: buildVerifyForbiddenReply(icons),
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const user = interaction.options.getUser(USER_OPTION, true);
      const result = await service.verify({
        userId: user.id,
        roleKey: interaction.options.getString(ROLE_OPTION, true),
        moderatorId: interaction.user.id,
        moderatorName: interaction.user.username,
      });

      await interaction.editReply({
        content: buildVerifyReply(result, user.id, icons),
        allowedMentions: { parse: [] },
      });

      if (result.kind === 'verified') {
        const data = { userId: user.id, moderatorId: interaction.user.id, roleId: result.roleId };
        await interaction.followUp({
          embeds: [buildVerifiedEmbed(data, icons)],
          allowedMentions: { parse: [] },
        });
      }
    },
  };
}
