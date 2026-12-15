import { EmbedBuilder } from 'discord.js';
import type { IconResolver } from '../../../shared/icons/icon-registry.js';
import type { UnverifyResult, VerifyResult } from '../services/verification.service.js';

/** Textos de `/verificar` y `/desverificar`. Los iconos se piden siempre a `icons`. */

const VERIFIED_COLOR = 0x3ba55d;
const UNVERIFIED_COLOR = 0xed4245;
/** Menciones de rol que caben con seguridad en un campo de embed (1024 caracteres). */
const MAX_LISTED_ROLES = 35;

export interface VerificationMessageData {
  readonly userId: string;
  readonly moderatorId: string;
}

/** Confirmación pública que queda en el canal donde se usó `/verificar`. */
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

/** Confirmación pública de `/desverificar`; los roles listados sirven para restaurarlos. */
export function buildUnverifiedEmbed(
  data: VerificationMessageData & { readonly removedRoleIds: readonly string[] },
  icons: IconResolver,
): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(UNVERIFIED_COLOR)
    .setTitle(`${icons.get('ban')} Usuario desverificado`)
    .addFields(
      { name: 'Usuario', value: `<@${data.userId}>`, inline: true },
      { name: 'Desverificado por', value: `<@${data.moderatorId}>`, inline: true },
      { name: 'Roles quitados', value: listRoles(data.removedRoleIds) },
    )
    .setTimestamp();
}

/** Respuesta privada para quien ejecutó `/verificar`. */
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
      return buildNotMemberReply(userId, icons);
    case 'forbidden':
      return `${icons.get('circle-x')} No puedo asignar <@&${result.roleId}>. ${HIERARCHY_HELP}`;
    case 'unknown-role':
      return buildUnknownRoleReply(icons);
  }
}

/** Respuesta privada para quien ejecutó `/desverificar`. */
export function buildUnverifyReply(
  result: UnverifyResult,
  userId: string,
  icons: IconResolver,
): string {
  switch (result.kind) {
    case 'unverified':
      return `${icons.get('circle-check')} <@${userId}> desverificado.${describeKeptRoles(result.keptRoleIds)}`;
    case 'already-unverified':
      return `${icons.get('circle-check')} <@${userId}> ya estaba sin verificar.${describeKeptRoles(result.keptRoleIds)}`;
    case 'not-member':
      return buildNotMemberReply(userId, icons);
    case 'self':
      return `${icons.get('circle-x')} No puedes desverificarte a ti mismo.`;
    case 'bot':
      return `${icons.get('circle-x')} No se puede desverificar a un bot.`;
    case 'outranked':
      return `${icons.get('ban')} No puedes desverificar a <@${userId}>: tiene un rango igual o superior al tuyo.`;
    case 'forbidden':
      return `${icons.get('circle-x')} No pude cambiar sus roles. ${HIERARCHY_HELP}`;
    case 'unknown-role':
      return buildUnknownRoleReply(icons);
  }
}

export function buildVerifyForbiddenReply(icons: IconResolver): string {
  return `${icons.get('ban')} Necesitas el permiso **Gestionar roles** para usar este comando.`;
}

const HIERARCHY_HELP =
  'En **Ajustes del servidor → Roles**, arrastra el rol del bot **por encima** de esos roles y dale el permiso **Gestionar roles**.';

function buildNotMemberReply(userId: string, icons: IconResolver): string {
  return `${icons.get('circle-x')} <@${userId}> no está en el servidor.`;
}

function buildUnknownRoleReply(icons: IconResolver): string {
  return `${icons.get('circle-x')} Uno de los roles ya no existe en el servidor. Hay que actualizar su ID en la configuración del bot.`;
}

function describeKeptRoles(roleIds: readonly string[]): string {
  if (roleIds.length === 0) return '';
  return ` No pude quitarle ${listRoles(roleIds)}: están por encima del rol del bot o los gestiona Discord (boost, integraciones).`;
}

function listRoles(roleIds: readonly string[]): string {
  if (roleIds.length === 0) return 'Ninguno';
  const listed = roleIds.slice(0, MAX_LISTED_ROLES).map((roleId) => `<@&${roleId}>`);
  const remaining = roleIds.length - listed.length;
  return remaining > 0 ? `${listed.join(', ')} y ${remaining} más` : listed.join(', ');
}
