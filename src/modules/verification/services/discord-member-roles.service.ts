import { type Client, DiscordAPIError, type Guild, RESTJSONErrorCodes } from 'discord.js';
import type {
  MemberRolesGateway,
  MemberSnapshot,
  RoleChangeOutcome,
} from '../domain/verification.ports.js';

/** Adaptador de Discord: lee y cambia los roles de los miembros del servidor. */
export class DiscordMemberRolesGateway implements MemberRolesGateway {
  constructor(
    private readonly client: Client,
    private readonly guildId: string,
  ) {}

  async findMember(userId: string): Promise<MemberSnapshot | null> {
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
    } catch (error: unknown) {
      if (
        hasCode(error, RESTJSONErrorCodes.UnknownMember) ||
        hasCode(error, RESTJSONErrorCodes.UnknownUser)
      ) {
        return null;
      }
      throw error;
    }
  }

  addRole(userId: string, roleId: string, reason: string): Promise<RoleChangeOutcome> {
    return this.change(async (guild) => {
      await guild.members.addRole({ user: userId, role: roleId, reason });
    });
  }

  removeRole(userId: string, roleId: string, reason: string): Promise<RoleChangeOutcome> {
    return this.change(async (guild) => {
      await guild.members.removeRole({ user: userId, role: roleId, reason });
    });
  }

  setRoles(userId: string, roleIds: readonly string[], reason: string): Promise<RoleChangeOutcome> {
    return this.change(async (guild) => {
      await guild.members.edit(userId, { roles: [...roleIds], reason });
    });
  }

  async findUnassignableRoleIds(roleIds: readonly string[]): Promise<readonly string[]> {
    const guild = await this.fetchGuild();
    await guild.members.fetchMe({ force: true });
    const roles = await guild.roles.fetch();
    return roleIds.filter((roleId) => roles.get(roleId)?.editable !== true);
  }

  private async change(apply: (guild: Guild) => Promise<void>): Promise<RoleChangeOutcome> {
    try {
      await apply(await this.fetchGuild());
      return 'ok';
    } catch (error: unknown) {
      if (hasCode(error, RESTJSONErrorCodes.MissingPermissions)) return 'forbidden';
      if (hasCode(error, RESTJSONErrorCodes.UnknownRole)) return 'unknown-role';
      throw error;
    }
  }

  private fetchGuild(): Promise<Guild> {
    return this.client.guilds.fetch(this.guildId);
  }
}

function hasCode(error: unknown, code: RESTJSONErrorCodes): boolean {
  return error instanceof DiscordAPIError && error.code === code;
}
