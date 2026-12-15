import { DiscordAPIError, RESTJSONErrorCodes } from 'discord.js';
/** Adaptador de Discord: lee y cambia los roles de los miembros del servidor. */
export class DiscordMemberRolesGateway {
    client;
    guildId;
    constructor(client, guildId) {
        this.client = client;
        this.guildId = guildId;
    }
    async findMember(userId) {
        const guild = await this.fetchGuild();
        // `force`: sin el intent de miembros la caché no se entera de los cambios de roles.
        await guild.members.fetchMe({ force: true });
        try {
            const member = await guild.members.fetch({ user: userId, force: true });
            const roles = member.roles.cache.filter((role) => role.id !== guild.id);
            return {
                roleIds: roles.map((role) => role.id),
                removableRoleIds: roles.filter((role) => role.editable).map((role) => role.id),
                highestRolePosition: member.roles.highest.position,
                isOwner: guild.ownerId === userId,
                isBot: member.user.bot,
            };
        }
        catch (error) {
            if (hasCode(error, RESTJSONErrorCodes.UnknownMember) ||
                hasCode(error, RESTJSONErrorCodes.UnknownUser)) {
                return null;
            }
            throw error;
        }
    }
    addRole(userId, roleId, reason) {
        return this.change(async (guild) => {
            await guild.members.addRole({ user: userId, role: roleId, reason });
        });
    }
    removeRole(userId, roleId, reason) {
        return this.change(async (guild) => {
            await guild.members.removeRole({ user: userId, role: roleId, reason });
        });
    }
    setRoles(userId, roleIds, reason) {
        return this.change(async (guild) => {
            await guild.members.edit(userId, { roles: [...roleIds], reason });
        });
    }
    async findUnassignableRoleIds(roleIds) {
        const guild = await this.fetchGuild();
        await guild.members.fetchMe({ force: true });
        const roles = await guild.roles.fetch();
        return roleIds.filter((roleId) => roles.get(roleId)?.editable !== true);
    }
    async change(apply) {
        try {
            await apply(await this.fetchGuild());
            return 'ok';
        }
        catch (error) {
            if (hasCode(error, RESTJSONErrorCodes.MissingPermissions))
                return 'forbidden';
            if (hasCode(error, RESTJSONErrorCodes.UnknownRole))
                return 'unknown-role';
            throw error;
        }
    }
    fetchGuild() {
        return this.client.guilds.fetch(this.guildId);
    }
}
function hasCode(error, code) {
    return error instanceof DiscordAPIError && error.code === code;
}
//# sourceMappingURL=discord-member-roles.service.js.map