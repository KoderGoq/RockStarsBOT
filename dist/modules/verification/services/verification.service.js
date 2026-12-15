/** Verifica miembros: les da el rol elegido y les quita los que ya no corresponden. */
export class VerificationService {
    deps;
    constructor(deps) {
        this.deps = deps;
    }
    async verify(request) {
        const { gateway, logger } = this.deps;
        const roleId = this.findRoleId(request.roleKey);
        const currentRoleIds = await gateway.findRoleIds(request.userId);
        if (currentRoleIds === null)
            return { kind: 'not-member' };
        const reason = `Verificado por ${request.moderatorName}`;
        const alreadyHadRole = currentRoleIds.includes(roleId);
        if (!alreadyHadRole) {
            const outcome = await gateway.addRole(request.userId, roleId, reason);
            if (outcome !== 'ok')
                return { kind: outcome, roleId };
        }
        const removedRoleIds = [];
        const keptRoleIds = [];
        for (const staleRoleId of this.rolesToRemove(roleId, currentRoleIds)) {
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
        return [...new Set([...config.removeOnVerify, ...others])].filter((roleId) => roleId !== grantedRoleId && currentRoleIds.includes(roleId));
    }
}
//# sourceMappingURL=verification.service.js.map