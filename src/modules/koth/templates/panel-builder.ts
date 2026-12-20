import {
  ContainerBuilder,
  MessageFlags,
  SeparatorBuilder,
  SeparatorSpacingSize,
  TextDisplayBuilder,
} from 'discord.js';

/**
 * Tarjeta común a los paneles y avisos de KOTH, con el formato de componentes de Discord:
 * barra de color lateral, bloques de texto con títulos (`#`, `##`, `###`, `-#`) y una línea
 * divisoria entre cada bloque. Al ser un solo sitio, todos los mensajes comparten el estilo.
 */
export interface PanelPayload {
  readonly components: ContainerBuilder[];
  readonly flags: MessageFlags.IsComponentsV2;
}

export function buildPanelPayload(accentColor: number, blocks: readonly string[]): PanelPayload {
  const container = new ContainerBuilder().setAccentColor(accentColor);

  blocks.forEach((block, index) => {
    if (index > 0) {
      container.addSeparatorComponents(
        new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small),
      );
    }
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(block));
  });

  return { components: [container], flags: MessageFlags.IsComponentsV2 };
}
