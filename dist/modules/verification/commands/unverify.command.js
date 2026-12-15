import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { buildUnverifiedEmbed, buildUnverifyReply, buildVerifyForbiddenReply, } from '../templates/verification-messages.js';
const COMMAND_NAME = 'desverificar';
const USER_OPTION = 'usuario';
/** `/desverificar usuario`: le quita sus roles y lo deja como "no verificado". */
export function createUnverifyCommand(deps) {
    const { service, icons } = deps;
    const builder = new SlashCommandBuilder()
        .setName(COMMAND_NAME)
        .setDescription('Quita los roles a un miembro y lo deja como no verificado (solo staff)')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
        .addUserOption((option) => option.setName(USER_OPTION).setDescription('Miembro a desverificar').setRequired(true));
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
            const result = await service.unverify({
                userId: user.id,
                moderatorId: interaction.user.id,
                moderatorName: interaction.user.username,
            });
            await interaction.editReply({
                content: buildUnverifyReply(result, user.id, icons),
                allowedMentions: { parse: [] },
            });
            if (result.kind === 'unverified') {
                const data = {
                    userId: user.id,
                    moderatorId: interaction.user.id,
                    removedRoleIds: result.removedRoleIds,
                };
                await interaction.followUp({
                    embeds: [buildUnverifiedEmbed(data, icons)],
                    allowedMentions: { parse: [] },
                });
            }
        },
    };
}
//# sourceMappingURL=unverify.command.js.map