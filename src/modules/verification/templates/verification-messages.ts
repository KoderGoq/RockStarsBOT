import { EmbedBuilder } from 'discord.js';
import type { IconResolver } from '../../../shared/icons/icon-registry.js';
import type { VerifyResult } from '../services/verification.service.js';

/** Textos de `/verificar`. Como en el resto del bot, los iconos se piden a `icons`. */

const VERIFIED_COLOR = 0x3ba55d;

export interface VerificationMessageData {
  readonly userId: string;
  readonly moderatorId: string;
}

/** Confirmación pública que queda en el canal donde se usó el comando. */
export function buildVerifiedEmbed(
  data: VerificationMessageData & { readonly roleId: string },
  icons: IconResolver,
): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(VERIFIED_COLOR)
    .setTitle(`${icons.get('circle-check')} Usuario verificado`)
    .addFields(
      { name: 'Usuario', value: `<@${data.userId}>`, inline: true },
      { name: 'Rol', value: `<@&${data.roleId}>`, inline: true },
      { name: 'Verificado por', value: `<@${data.moderatorId}>`, inline: true },
    )
    .setTimestamp();
}

/** Respuesta privada para quien ejecutó el comando. */
export function buildVerifyReply(
  result: VerifyResult,
  userId: string,
  icons: IconResolver,
): string {
  switch (result.kind) {
    case 'verified':
      return `${icons.get('circle-check')} <@${userId}> verificado.${describeKeptRoles(result.keptRoleIds)}`;
    case 'already-verified':
      return `${icons.get('circle-check')} <@${userId}> ya tenía el rol <@&${result.roleId}>.${describeKeptRoles(result.keptRoleIds)}`;
    case 'not-member':
      return `${icons.get('circle-x')} <@${userId}> no está en el servidor.`;
    case 'forbidden':
      return (
        `${icons.get('circle-x')} No puedo asignar <@&${result.roleId}>. En **Ajustes del servidor → Roles**, ` +
        'arrastra el rol del bot **por encima** de ese rol y dale el permiso **Gestionar roles**.'
      );
    case 'unknown-role':
      return `${icons.get('circle-x')} Ese rol ya no existe en el servidor. Hay que actualizar su ID en la configuración del bot.`;
  }
}

export function buildVerifyForbiddenReply(icons: IconResolver): string {
  return `${icons.get('ban')} Solo quien tenga el permiso **Gestionar roles** puede verificar.`;
}

function describeKeptRoles(roleIds: readonly string[]): string {
  if (roleIds.length === 0) return '';
  const roles = roleIds.map((roleId) => `<@&${roleId}>`).join(', ');
  return ` No pude quitarle ${roles}: revisa que el rol del bot esté por encima.`;
}
