/** Verifica y desverifica miembros cambiándoles los roles. */
export class VerificationService {
    deps;
    constructor(deps) {
        this.deps = deps;
    }
    /** Da el rol elegido y quita "no verificado". */
    async verify(request) {
        const { gateway, logger } = this.deps;
        const roleId = this.findRoleId(request.roleKey);
        const member = await gateway.findMember(request.userId);
        if (member === null)
            return { kind: 'not-member' };
        const reason = `Verificado por ${request.moderatorName}`;
        const alreadyHadRole = member.roleIds.includes(roleId);
        if (!alreadyHadRole) {
            const outcome = await gateway.addRole(request.userId, roleId, reason);
            if (outcome !== 'ok')
                return { kind: outcome, roleId };
        }
        const removedRoleIds = [];
        const keptRoleIds = [];
        for (const staleRoleId of this.rolesToRemove(roleId, member.roleIds)) {
            const outcome = await gateway.removeRole(request.userId, staleRoleId, reason);
            (outcome === 'ok' ? removedRoleIds : keptRoleIds).push(staleRoleId);
        }
        const nothingChanged = alreadyHadRole && removedRoleIds.length === 0;
        logger.info({
            userId: request.userId,
            moderatorId: request.moderatorId,
            roleId,
            removedRoleIds,
            keptRoleIds,
        }, 'Miembro verificado');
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
    async unverify(request) {
        const { gateway, config, logger } = this.deps;
        if (request.userId === request.moderatorId)
            return { kind: 'self' };
        const target = await gateway.findMember(request.userId);
        if (target === null)
            return { kind: 'not-member' };
        if (target.isBot)
            return { kind: 'bot' };
        const moderator = await gateway.findMember(request.moderatorId);
        if (moderator === null || !outranks(moderator, target))
            return { kind: 'outranked' };
        const { unverifiedRoleId } = config;
        const removedRoleIds = target.removableRoleIds.filter((id) => id !== unverifiedRoleId);
        const keptRoleIds = target.roleIds.filter((id) => id !== unverifiedRoleId && !target.removableRoleIds.includes(id));
        if (removedRoleIds.length === 0 && target.roleIds.includes(unverifiedRoleId)) {
            return { kind: 'already-unverified', removedRoleIds, keptRoleIds };
        }
        const outcome = await gateway.setRoles(request.userId, [...keptRoleIds, unverifiedRoleId], `Desverificado por ${request.moderatorName}`);
        if (outcome !== 'ok')
            return { kind: outcome };
        // Los roles quitados quedan en el log, por si hay que devolverlos.
        logger.info({
            userId: request.userId,
            moderatorId: request.moderatorId,
            removedRoleIds,
            keptRoleIds,
        }, 'Miembro desverificado');
        return { kind: 'unverified', removedRoleIds, keptRoleIds };
    }
    findRoleId(roleKey) {
        const role = this.deps.config.roles.find((candidate) => candidate.key === roleKey);
        if (role === undefined) {
            throw new Error(`Rol de verificación desconocido: ${roleKey}`);
        }
        return role.roleId;
    }
    /** De los roles que el miembro tiene ahora, los que sobran tras verificarlo. */
    rolesToRemove(grantedRoleId, currentRoleIds) {
        const { config } = this.deps;
        const others = config.exclusiveRoles ? config.roles.map((role) => role.roleId) : [];
        return [...new Set([config.unverifiedRoleId, ...others])].filter((roleId) => roleId !== grantedRoleId && currentRoleIds.includes(roleId));
    }
}
/** Misma regla que usa Discord al moderar: solo sobre rangos estrictamente inferiores. */
function outranks(moderator, target) {
    if (moderator.isOwner)
        return true;
    return !target.isOwner && moderator.highestRolePosition > target.highestRolePosition;
}
//# sourceMappingURL=verification.service.js.map