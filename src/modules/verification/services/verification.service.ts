import type { Logger } from 'pino';
import type { VerificationConfig } from '../../../config/verification.config.js';
import type { MemberRolesGateway, MemberSnapshot } from '../domain/verification.ports.js';

export interface ModerationRequest {
  readonly userId: string;
  readonly moderatorId: string;
  readonly moderatorName: string;
}

export interface VerifyRequest extends ModerationRequest {
  readonly roleKey: string;
}

export type VerifyResult =
  | {
      /** `already-verified`: ya tenía el rol y no hubo nada que cambiar. */
      readonly kind: 'verified' | 'already-verified';
      readonly roleId: string;
      readonly removedRoleIds: readonly string[];
      /** Roles que debían quitarse y el bot no pudo quitar. */
      readonly keptRoleIds: readonly string[];
    }
  | { readonly kind: 'not-member' }
  | { readonly kind: 'forbidden' | 'unknown-role'; readonly roleId: string };

export type UnverifyResult =
  | {
      /** `already-unverified`: ya estaba sin verificar y no había nada que quitar. */
      readonly kind: 'unverified' | 'already-unverified';
      readonly removedRoleIds: readonly string[];
      /** Roles que conserva porque el bot no puede quitarlos. */
      readonly keptRoleIds: readonly string[];
    }
  | { readonly kind: 'not-member' | 'self' | 'bot' }
  /** El objetivo tiene un rango igual o superior al de quien lo pide. */
  | { readonly kind: 'outranked' }
  | { readonly kind: 'forbidden' | 'unknown-role' };

export interface VerificationServiceDependencies {
  readonly config: VerificationConfig;
  readonly gateway: MemberRolesGateway;
  readonly logger: Logger;
}

/** Verifica y desverifica miembros cambiándoles los roles. */
export class VerificationService {
  constructor(private readonly deps: VerificationServiceDependencies) {}

  /** Da el rol elegido y quita "no verificado". */
  async verify(request: VerifyRequest): Promise<VerifyResult> {
    const { gateway, logger } = this.deps;
    const roleId = this.findRoleId(request.roleKey);

    const member = await gateway.findMember(request.userId);
    if (member === null) return { kind: 'not-member' };

    const reason = `Verificado por ${request.moderatorName}`;
    const alreadyHadRole = member.roleIds.includes(roleId);
    if (!alreadyHadRole) {
      const outcome = await gateway.addRole(request.userId, roleId, reason);
      if (outcome !== 'ok') return { kind: outcome, roleId };
    }

    const removedRoleIds: string[] = [];
    const keptRoleIds: string[] = [];
    for (const staleRoleId of this.rolesToRemove(roleId, member.roleIds)) {
      const outcome = await gateway.removeRole(request.userId, staleRoleId, reason);
      (outcome === 'ok' ? removedRoleIds : keptRoleIds).push(staleRoleId);
    }

    const nothingChanged = alreadyHadRole && removedRoleIds.length === 0;
    logger.info(
      {
        userId: request.userId,
        moderatorId: request.moderatorId,
        roleId,
        removedRoleIds,
        keptRoleIds,
      },
      'Miembro verificado',
    );
    return {
      kind: nothingChanged ? 'already-verified' : 'verified',
      roleId,
      removedRoleIds,
      keptRoleIds,
    };
  }

  /**
   * Deja al miembro como recién llegado: le quita todos los roles que el bot pueda quitar y
   * le pone "no verificado". Nadie puede desverificarse a sí mismo, a un bot, ni a alguien
   * con un rango igual o superior al suyo.
   */
  async unverify(request: ModerationRequest): Promise<UnverifyResult> {
    const { gateway, config, logger } = this.deps;
    if (request.userId === request.moderatorId) return { kind: 'self' };

    const target = await gateway.findMember(request.userId);
    if (target === null) return { kind: 'not-member' };
    if (target.isBot) return { kind: 'bot' };

    const moderator = await gateway.findMember(request.moderatorId);
    if (moderator === null || !outranks(moderator, target)) return { kind: 'outranked' };

    const { unverifiedRoleId } = config;
    const removedRoleIds = target.removableRoleIds.filter((id) => id !== unverifiedRoleId);
    const keptRoleIds = target.roleIds.filter(
      (id) => id !== unverifiedRoleId && !target.removableRoleIds.includes(id),
    );
    if (removedRoleIds.length === 0 && target.roleIds.includes(unverifiedRoleId)) {
      return { kind: 'already-unverified', removedRoleIds, keptRoleIds };
    }

    const outcome = await gateway.setRoles(
      request.userId,
      [...keptRoleIds, unverifiedRoleId],
      `Desverificado por ${request.moderatorName}`,
    );
    if (outcome !== 'ok') return { kind: outcome };

    // Los roles quitados quedan en el log, por si hay que devolverlos.
    logger.info(
      {
        userId: request.userId,
        moderatorId: request.moderatorId,
        removedRoleIds,
        keptRoleIds,
      },
      'Miembro desverificado',
    );
    return { kind: 'unverified', removedRoleIds, keptRoleIds };
  }

  private findRoleId(roleKey: string): string {
    const role = this.deps.config.roles.find((candidate) => candidate.key === roleKey);
    if (role === undefined) {
      throw new Error(`Rol de verificación desconocido: ${roleKey}`);
    }
    return role.roleId;
  }

  /** De los roles que el miembro tiene ahora, los que sobran tras verificarlo. */
  private rolesToRemove(grantedRoleId: string, currentRoleIds: readonly string[]): string[] {
    const { config } = this.deps;
    const others = config.exclusiveRoles ? config.roles.map((role) => role.roleId) : [];

    return [...new Set([config.unverifiedRoleId, ...others])].filter(
      (roleId) => roleId !== grantedRoleId && currentRoleIds.includes(roleId),
    );
  }
}

/** Misma regla que usa Discord al moderar: solo sobre rangos estrictamente inferiores. */
function outranks(moderator: MemberSnapshot, target: MemberSnapshot): boolean {
  if (moderator.isOwner) return true;
  return !target.isOwner && moderator.highestRolePosition > target.highestRolePosition;
}
