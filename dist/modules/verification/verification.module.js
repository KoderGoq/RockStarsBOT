import { verificationConfig } from '../../config/verification.config.js';
import { createUnverifyCommand } from './commands/unverify.command.js';
import { createVerifyCommand } from './commands/verify.command.js';
import { DiscordMemberRolesGateway } from './services/discord-member-roles.service.js';
import { VerificationService } from './services/verification.service.js';
/** Composición del módulo de verificación (`/verificar`). */
export function createVerificationModule(context) {
    const { env, client, icons, logger } = context;
    const gateway = new DiscordMemberRolesGateway(client, env.DISCORD_GUILD_ID);
    const service = new VerificationService({ config: verificationConfig, gateway, logger });
    return {
        commands: [
            createVerifyCommand({ config: verificationConfig, service, icons }),
            createUnverifyCommand({ service, icons }),
        ],
        buttons: [],
        module: {
            name: 'verification',
            async start() {
                // Solo avisa: un problema de roles no debe impedir que arranque el resto del bot.
                try {
                    const unassignable = await gateway.findUnassignableRoleIds([
                        ...verificationConfig.roles.map((role) => role.roleId),
                        verificationConfig.unverifiedRoleId,
                    ]);
                    if (unassignable.length > 0) {
                        logger.warn({ roleIds: unassignable }, '/verificar no podrá asignar estos roles: el bot necesita "Gestionar roles" y estar por encima de ellos');
                    }
                }
                catch (error) {
                    logger.warn({ err: error }, 'No se pudieron comprobar los roles de verificación');
                }
            },
            stop: () => Promise.resolve(),
        },
    };
}
//# sourceMappingURL=verification.module.js.map