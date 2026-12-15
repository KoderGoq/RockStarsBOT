import type { ChatInputCommandInteraction } from 'discord.js';
import { describe, expect, it, vi } from 'vitest';
import {
  type VerificationConfig,
  verificationConfig,
} from '../../src/config/verification.config.js';
import { createVerifyCommand } from '../../src/modules/verification/commands/verify.command.js';
import type {
  MemberRolesGateway,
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
const UNVERIFIED = verificationConfig.removeOnVerify[0]!;

/** Gateway simulado: guarda los roles en memoria. */
class FakeRolesGateway implements MemberRolesGateway {
  addOutcome: RoleChangeOutcome = 'ok';
  removeOutcome: RoleChangeOutcome = 'ok';

  constructor(public roleIds: string[] | null) {}

  findRoleIds(): Promise<readonly string[] | null> {
    return Promise.resolve(this.roleIds === null ? null : [...this.roleIds]);
  }

  addRole(_userId: string, roleId: string): Promise<RoleChangeOutcome> {
    if (this.addOutcome === 'ok') this.roleIds?.push(roleId);
    return Promise.resolve(this.addOutcome);
  }

  removeRole(_userId: string, roleId: string): Promise<RoleChangeOutcome> {
    if (this.removeOutcome === 'ok') this.roleIds = this.roleIds!.filter((id) => id !== roleId);
    return Promise.resolve(this.removeOutcome);
  }

  findUnassignableRoleIds(): Promise<readonly string[]> {
    return Promise.resolve([]);
  }
}

function createService(gateway: FakeRolesGateway, overrides: Partial<VerificationConfig> = {}) {
  return new VerificationService({
    config: { ...verificationConfig, ...overrides },
    gateway,
    logger: silentLogger,
  });
}

const request = { userId: 'u1', roleKey: 'member', moderatorId: 'm1', moderatorName: 'mod' };

describe('VerificationService', () => {
  it('da el rol elegido y quita "no verificado"', async () => {
    const gateway = new FakeRolesGateway([UNVERIFIED]);

    const result = await createService(gateway).verify(request);

    expect(result).toMatchObject({ kind: 'verified', removedRoleIds: [UNVERIFIED] });
    expect(gateway.roleIds).toEqual([MEMBER]);
  });

  it('por defecto conserva los otros roles de verificación', async () => {
    const gateway = new FakeRolesGateway([INVITADOS]);

    await createService(gateway).verify(request);

    expect(gateway.roleIds).toEqual([INVITADOS, MEMBER]);
  });

  it('con roles exclusivos quita los otros dos', async () => {
    const gateway = new FakeRolesGateway([FRIENDS, INVITADOS, 'otro-rol']);

    await createService(gateway, { exclusiveRoles: true }).verify(request);

    expect(gateway.roleIds).toEqual(['otro-rol', MEMBER]);
  });

  it('avisa si ya tenía el rol y no hay nada que cambiar', async () => {
    const result = await createService(new FakeRolesGateway([MEMBER])).verify(request);

    expect(result.kind).toBe('already-verified');
  });

  it('no hace nada si la persona no está en el servidor', async () => {
    const result = await createService(new FakeRolesGateway(null)).verify(request);

    expect(result).toEqual({ kind: 'not-member' });
  });

  it('si no puede dar el rol, no quita nada', async () => {
    const gateway = new FakeRolesGateway([UNVERIFIED]);
    gateway.addOutcome = 'forbidden';

    const result = await createService(gateway).verify(request);

    expect(result).toEqual({ kind: 'forbidden', roleId: MEMBER });
    expect(gateway.roleIds).toEqual([UNVERIFIED]);
  });

  it('indica los roles que no pudo quitar', async () => {
    const gateway = new FakeRolesGateway([UNVERIFIED]);
    gateway.removeOutcome = 'forbidden';

    const result = await createService(gateway).verify(request);

    expect(result).toMatchObject({ kind: 'verified', keptRoleIds: [UNVERIFIED] });
  });
});

describe('/verificar', () => {
  function setup(canManageRoles: boolean) {
    const gateway = new FakeRolesGateway([]);
    const command = createVerifyCommand({
      config: verificationConfig,
      service: createService(gateway),
      icons: createLoadedIconRegistry(),
    });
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
    return { gateway, command, interaction, ...replies };
  }

  it('ofrece exactamente los tres roles, con usuario y rol obligatorios', () => {
    const { command } = setup(true);
    const [user, role] = command.data.options ?? [];

    expect(user).toMatchObject({ name: 'usuario', required: true });
    expect(role).toMatchObject({ name: 'rol', required: true });
    expect(JSON.stringify(role)).toContain('┇ᴍᴇᴍʙᴇʀ');
    expect(JSON.stringify(role)).toContain('┇ꜰʀɪᴇɴᴅꜱ');
    expect(JSON.stringify(role)).toContain('┇ɪɴᴠɪᴛᴀᴅᴏꜱ');
  });

  it('verifica y publica la confirmación', async () => {
    const { command, interaction, gateway, followUp } = setup(true);

    await command.execute(interaction);

    expect(gateway.roleIds).toEqual([FRIENDS]);
    expect(followUp).toHaveBeenCalledOnce();
  });

  it('sin "Gestionar roles" no cambia nada', async () => {
    const { command, interaction, gateway, reply, followUp } = setup(false);

    await command.execute(interaction);

    expect(gateway.roleIds).toEqual([]);
    expect(reply).toHaveBeenCalledOnce();
    expect(followUp).not.toHaveBeenCalled();
  });
});
