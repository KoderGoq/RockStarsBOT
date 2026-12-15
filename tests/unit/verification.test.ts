import type { ChatInputCommandInteraction } from 'discord.js';
import { describe, expect, it, vi } from 'vitest';
import {
  type VerificationConfig,
  verificationConfig,
} from '../../src/config/verification.config.js';
import { createUnverifyCommand } from '../../src/modules/verification/commands/unverify.command.js';
import { createVerifyCommand } from '../../src/modules/verification/commands/verify.command.js';
import type {
  MemberRolesGateway,
  MemberSnapshot,
  RoleChangeOutcome,
} from '../../src/modules/verification/domain/verification.ports.js';
import { VerificationService } from '../../src/modules/verification/services/verification.service.js';
import { createLoadedIconRegistry } from '../helpers/icons.js';
import { silentLogger } from '../helpers/scheduler.js';

const [MEMBER, FRIENDS, INVITADOS] = verificationConfig.roles.map((role) => role.roleId) as [
  string,
  string,
  string,
];
const UNVERIFIED = verificationConfig.unverifiedRoleId;
const BOOSTER = 'rol-booster';

/** Gateway simulado: guarda los roles de cada usuario en memoria. */
class FakeRolesGateway implements MemberRolesGateway {
  outcome: RoleChangeOutcome = 'ok';
  private readonly members = new Map<string, MemberSnapshot>();

  set(userId: string, roleIds: string[], overrides: Partial<MemberSnapshot> = {}): void {
    this.members.set(userId, {
      roleIds,
      removableRoleIds: roleIds.filter((id) => id !== BOOSTER),
      highestRolePosition: 10,
      isOwner: false,
      isBot: false,
      ...overrides,
    });
  }

  rolesOf(userId: string): readonly string[] {
    return this.members.get(userId)?.roleIds ?? [];
  }

  findMember(userId: string): Promise<MemberSnapshot | null> {
    return Promise.resolve(this.members.get(userId) ?? null);
  }

  addRole(userId: string, roleId: string): Promise<RoleChangeOutcome> {
    return this.apply(userId, [...this.rolesOf(userId), roleId]);
  }

  removeRole(userId: string, roleId: string): Promise<RoleChangeOutcome> {
    return this.apply(
      userId,
      this.rolesOf(userId).filter((id) => id !== roleId),
    );
  }

  setRoles(userId: string, roleIds: readonly string[]): Promise<RoleChangeOutcome> {
    return this.apply(userId, [...roleIds]);
  }

  findUnassignableRoleIds(): Promise<readonly string[]> {
    return Promise.resolve([]);
  }

  private apply(userId: string, roleIds: string[]): Promise<RoleChangeOutcome> {
    const member = this.members.get(userId);
    if (this.outcome === 'ok' && member) {
      const removableRoleIds = roleIds.filter((id) => id !== BOOSTER);
      this.members.set(userId, { ...member, roleIds, removableRoleIds });
    }
    return Promise.resolve(this.outcome);
  }
}

/** Servidor con un moderador (rango 50) y el miembro `u1` con los roles indicados. */
function createGateway(roleIds: string[] = []): FakeRolesGateway {
  const gateway = new FakeRolesGateway();
  gateway.set('u1', roleIds);
  gateway.set('m1', ['staff'], { highestRolePosition: 50 });
  return gateway;
}

function createService(gateway: FakeRolesGateway, overrides: Partial<VerificationConfig> = {}) {
  return new VerificationService({
    config: { ...verificationConfig, ...overrides },
    gateway,
    logger: silentLogger,
  });
}

const request = { userId: 'u1', moderatorId: 'm1', moderatorName: 'mod' };
const verifyRequest = { ...request, roleKey: 'member' };

describe('verificar', () => {
  it('da el rol elegido y quita "no verificado"', async () => {
    const gateway = createGateway([UNVERIFIED]);

    const result = await createService(gateway).verify(verifyRequest);

    expect(result).toMatchObject({ kind: 'verified', removedRoleIds: [UNVERIFIED] });
    expect(gateway.rolesOf('u1')).toEqual([MEMBER]);
  });

  it('por defecto conserva los otros roles de verificación', async () => {
    const gateway = createGateway([INVITADOS]);

    await createService(gateway).verify(verifyRequest);

    expect(gateway.rolesOf('u1')).toEqual([INVITADOS, MEMBER]);
  });

  it('con roles exclusivos quita los otros dos', async () => {
    const gateway = createGateway([FRIENDS, INVITADOS, 'otro-rol']);

    await createService(gateway, { exclusiveRoles: true }).verify(verifyRequest);

    expect(gateway.rolesOf('u1')).toEqual(['otro-rol', MEMBER]);
  });

  it('avisa si ya tenía el rol y no hay nada que cambiar', async () => {
    const result = await createService(createGateway([MEMBER])).verify(verifyRequest);

    expect(result.kind).toBe('already-verified');
  });

  it('no hace nada si la persona no está en el servidor', async () => {
    const result = await createService(createGateway()).verify({
      ...verifyRequest,
      userId: 'fuera',
    });

    expect(result).toEqual({ kind: 'not-member' });
  });

  it('si no puede dar el rol, no quita nada', async () => {
    const gateway = createGateway([UNVERIFIED]);
    gateway.outcome = 'forbidden';

    const result = await createService(gateway).verify(verifyRequest);

    expect(result).toEqual({ kind: 'forbidden', roleId: MEMBER });
    expect(gateway.rolesOf('u1')).toEqual([UNVERIFIED]);
  });
});

describe('desverificar', () => {
  it('quita todos sus roles y deja solo "no verificado"', async () => {
    const gateway = createGateway([MEMBER, INVITADOS, 'otro-rol']);

    const result = await createService(gateway).unverify(request);

    expect(result).toMatchObject({
      kind: 'unverified',
      removedRoleIds: [MEMBER, INVITADOS, 'otro-rol'],
      keptRoleIds: [],
    });
    expect(gateway.rolesOf('u1')).toEqual([UNVERIFIED]);
  });

  it('conserva los roles que el bot no puede quitar y los indica', async () => {
    const gateway = createGateway([MEMBER, BOOSTER]);

    const result = await createService(gateway).unverify(request);

    expect(result).toMatchObject({ kind: 'unverified', keptRoleIds: [BOOSTER] });
    expect(gateway.rolesOf('u1')).toEqual([BOOSTER, UNVERIFIED]);
  });

  it('avisa si ya estaba sin verificar', async () => {
    const result = await createService(createGateway([UNVERIFIED])).unverify(request);

    expect(result.kind).toBe('already-unverified');
  });

  it.each([
    ['de rango superior', { highestRolePosition: 60 }],
    ['de su mismo rango', { highestRolePosition: 50 }],
    ['dueño del servidor', { isOwner: true, highestRolePosition: 1 }],
  ])('no permite tocar a alguien %s', async (_description, target) => {
    const gateway = createGateway();
    gateway.set('u1', [MEMBER], target);

    const result = await createService(gateway).unverify(request);

    expect(result).toEqual({ kind: 'outranked' });
    expect(gateway.rolesOf('u1')).toEqual([MEMBER]);
  });

  it('el dueño del servidor puede desverificar a cualquiera', async () => {
    const gateway = createGateway();
    gateway.set('u1', [MEMBER], { highestRolePosition: 60 });
    gateway.set('m1', [], { isOwner: true, highestRolePosition: 0 });

    const result = await createService(gateway).unverify(request);

    expect(result.kind).toBe('unverified');
  });

  it('no permite desverificarse a uno mismo ni a un bot', async () => {
    const gateway = createGateway();
    gateway.set('u1', [MEMBER], { isBot: true });
    const service = createService(gateway);

    expect(await service.unverify({ ...request, userId: 'm1' })).toEqual({ kind: 'self' });
    expect(await service.unverify(request)).toEqual({ kind: 'bot' });
    expect(gateway.rolesOf('u1')).toEqual([MEMBER]);
  });

  it('si Discord lo rechaza, no cambia nada', async () => {
    const gateway = createGateway([MEMBER]);
    gateway.outcome = 'forbidden';

    const result = await createService(gateway).unverify(request);

    expect(result).toEqual({ kind: 'forbidden' });
    expect(gateway.rolesOf('u1')).toEqual([MEMBER]);
  });
});

describe('comandos de verificación', () => {
  const icons = createLoadedIconRegistry();

  function setup(canManageRoles: boolean) {
    const gateway = createGateway([UNVERIFIED]);
    const service = createService(gateway);
    const replies = {
      reply: vi.fn(() => Promise.resolve()),
      deferReply: vi.fn(() => Promise.resolve()),
      editReply: vi.fn(() => Promise.resolve()),
      followUp: vi.fn(() => Promise.resolve()),
    };
    const interaction = {
      ...replies,
      memberPermissions: { has: () => canManageRoles },
      user: { id: 'm1', username: 'mod' },
      options: { getUser: () => ({ id: 'u1' }), getString: () => 'friends' },
    } as unknown as ChatInputCommandInteraction;
    return {
      gateway,
      interaction,
      verify: createVerifyCommand({ config: verificationConfig, service, icons }),
      unverify: createUnverifyCommand({ service, icons }),
      ...replies,
    };
  }

  it('/verificar ofrece exactamente los tres roles, con usuario y rol obligatorios', () => {
    const [user, role] = setup(true).verify.data.options ?? [];

    expect(user).toMatchObject({ name: 'usuario', required: true });
    expect(role).toMatchObject({ name: 'rol', required: true });
    expect(JSON.stringify(role)).toContain('┇ᴍᴇᴍʙᴇʀ');
    expect(JSON.stringify(role)).toContain('┇ꜰʀɪᴇɴᴅꜱ');
    expect(JSON.stringify(role)).toContain('┇ɪɴᴠɪᴛᴀᴅᴏꜱ');
  });

  it('/verificar y /desverificar cambian los roles y publican la confirmación', async () => {
    const { verify, unverify, interaction, gateway, followUp } = setup(true);

    await verify.execute(interaction);
    expect(gateway.rolesOf('u1')).toEqual([FRIENDS]);

    await unverify.execute(interaction);
    expect(gateway.rolesOf('u1')).toEqual([UNVERIFIED]);
    expect(followUp).toHaveBeenCalledTimes(2);
  });

  it('sin "Gestionar roles" ninguno de los dos cambia nada', async () => {
    const { verify, unverify, interaction, gateway, reply, followUp } = setup(false);

    await verify.execute(interaction);
    await unverify.execute(interaction);

    expect(gateway.rolesOf('u1')).toEqual([UNVERIFIED]);
    expect(reply).toHaveBeenCalledTimes(2);
    expect(followUp).not.toHaveBeenCalled();
  });
});
