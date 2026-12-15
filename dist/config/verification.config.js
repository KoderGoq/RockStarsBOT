import { z } from 'zod';
/**
 * Configuración de `/verificar` y `/desverificar`. Los roles se identifican por su ID (no por
 * el nombre), así que renombrarlos en Discord no rompe nada. Si un rol se borra y se vuelve a
 * crear, hay que actualizar su ID aquí y ejecutar `pnpm commands:deploy`.
 */
const rawVerificationConfig = {
    /** Roles que se pueden dar con `/verificar`, en el orden en que aparecen en el comando. */
    roles: [
        { key: 'member', label: '┇ᴍᴇᴍʙᴇʀ', roleId: '1510104515062272177' },
        { key: 'friends', label: '┇ꜰʀɪᴇɴᴅꜱ', roleId: '1533303430972702842' },
        { key: 'invitados', label: '┇ɪɴᴠɪᴛᴀᴅᴏꜱ', roleId: '1581448385427279923' },
    ],
    /**
     * Rol de quien acaba de entrar (┇ɴᴏ ᴠᴇʀɪꜰɪᴄᴀᴅᴏ): `/verificar` lo quita y
     * `/desverificar` lo vuelve a poner en lugar de todos los demás.
     */
    unverifiedRoleId: '1510104515062272174',
    /**
     * Si es `true`, al dar uno de los roles de arriba se quitan los otros dos (un miembro solo
     * puede ser Member, Friend o Invitado). Si es `false`, solo se añade el elegido.
     */
    exclusiveRoles: false,
};
const roleId = z.string().regex(/^\d{17,20}$/, 'El ID de un rol debe tener entre 17 y 20 dígitos');
const verificationConfigSchema = z.object({
    roles: z
        .array(z.object({ key: z.string().min(1), label: z.string().min(1).max(100), roleId }))
        .min(1)
        .max(25)
        .refine((roles) => new Set(roles.map((role) => role.key)).size === roles.length, {
        message: 'Las claves de los roles deben ser únicas',
    })
        .refine((roles) => new Set(roles.map((role) => role.roleId)).size === roles.length, {
        message: 'No puede repetirse el mismo rol',
    }),
    unverifiedRoleId: roleId,
    exclusiveRoles: z.boolean(),
});
export const verificationConfig = verificationConfigSchema.parse(rawVerificationConfig);
//# sourceMappingURL=verification.config.js.map