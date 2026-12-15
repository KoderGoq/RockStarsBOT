/** Resultado de intentar dar o quitar un rol. Los fallos esperables no son excepciones. */
export type RoleChangeOutcome =
  | 'ok'
  /** El bot no tiene "Gestionar roles" o el rol está por encima del suyo. */
  | 'forbidden'
  /** El rol ya no existe en el servidor. */
  | 'unknown-role';

/** Puerto de salida para leer y cambiar los roles de un miembro. */
export interface MemberRolesGateway {
  /** IDs de los roles del usuario, o `null` si no está en el servidor. */
  findRoleIds(userId: string): Promise<readonly string[] | null>;

  addRole(userId: string, roleId: string, reason: string): Promise<RoleChangeOutcome>;

  removeRole(userId: string, roleId: string, reason: string): Promise<RoleChangeOutcome>;

  /** De los roles indicados, los que el bot no puede asignar ahora mismo. */
  findUnassignableRoleIds(roleIds: readonly string[]): Promise<readonly string[]>;
}
