import type { Logger } from 'pino';
import type { VerificationConfig } from '../../../config/verification.config.js';
import type { MemberRolesGateway } from '../domain/verification.ports.js';

export interface VerifyRequest {
  readonly userId: string;
  readonly roleKey: string;
  readonly moderatorId: string;
  readonly moderatorName: string;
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

export interface VerificationServiceDependencies {
  readonly config: VerificationConfig;
  readonly gateway: MemberRolesGateway;
  readonly logger: Logger;
}

/** Verifica miembros: les da el rol elegido y les quita los que ya no corresponden. */
export class VerificationService {
  constructor(private readonly deps: VerificationServiceDependencies) {}

  async verify(request: VerifyRequest): Promise<VerifyResult> {
    const { gateway, logger } = this.deps;
    const roleId = this.findRoleId(request.roleKey);

    const currentRoleIds = await gateway.findRoleIds(request.userId);
    if (currentRoleIds === null) return { kind: 'not-member' };

    const reason = `Verificado por ${request.moderatorName}`;
    const alreadyHadRole = currentRoleIds.includes(roleId);
    if (!alreadyHadRole) {
      const outcome = await gateway.addRole(request.userId, roleId, reason);
      if (outcome !== 'ok') return { kind: outcome, roleId };
    }

    const removedRoleIds: string[] = [];
    const keptRoleIds: string[] = [];
    for (const staleRoleId of this.rolesToRemove(roleId, currentRoleIds)) {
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

    return [...new Set([...config.removeOnVerify, ...others])].filter(
      (roleId) => roleId !== grantedRoleId && currentRoleIds.includes(roleId),
    );
  }
}
