import { type Client, DiscordAPIError, type Guild, RESTJSONErrorCodes } from 'discord.js';
import type { MemberRolesGateway, RoleChangeOutcome } from '../domain/verification.ports.js';

/** Adaptador de Discord: lee y cambia los roles de los miembros del servidor. */
export class DiscordMemberRolesGateway implements MemberRolesGateway {
  constructor(
    private readonly client: Client,
    private readonly guildId: string,
  ) {}

  async findRoleIds(userId: string): Promise<readonly string[] | null> {
    const guild = await this.fetchGuild();
    try {
      // `force`: sin el intent de miembros la caché no se entera de los cambios.
      const member = await guild.members.fetch({ user: userId, force: true });
      return [...member.roles.cache.keys()];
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
