/** Resultado de intentar cambiar roles. Los fallos esperables no son excepciones. */
export type RoleChangeOutcome =
  | 'ok'
  /** El bot no tiene "Gestionar roles" o el rol está por encima del suyo. */
  | 'forbidden'
  /** El rol ya no existe en el servidor. */
  | 'unknown-role';

/** Lo que hay que saber de un miembro antes de cambiarle los roles. */
export interface MemberSnapshot {
  /** Roles que tiene, sin contar `@everyone`. */
  readonly roleIds: readonly string[];
  /**
   * De los anteriores, los que el bot puede quitar: no los gestiona una integración
   * (boost, bots) y están por debajo del rol del bot.
   */
  readonly removableRoleIds: readonly string[];
  readonly highestRolePosition: number;
  readonly isOwner: boolean;
  readonly isBot: boolean;
}

/** Puerto de salida para leer y cambiar los roles de un miembro. */
export interface MemberRolesGateway {
  /** `null` si el usuario no está en el servidor. */
  findMember(userId: string): Promise<MemberSnapshot | null>;

  addRole(userId: string, roleId: string, reason: string): Promise<RoleChangeOutcome>;

  removeRole(userId: string, roleId: string, reason: string): Promise<RoleChangeOutcome>;

  /** Sustituye todos los roles del miembro en una sola operación. */
  setRoles(userId: string, roleIds: readonly string[], reason: string): Promise<RoleChangeOutcome>;

  /** De los roles indicados, los que el bot no puede asignar ahora mismo. */
  findUnassignableRoleIds(roleIds: readonly string[]): Promise<readonly string[]>;
}
