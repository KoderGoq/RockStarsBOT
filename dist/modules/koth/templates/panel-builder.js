import { ContainerBuilder, MessageFlags, SeparatorBuilder, SeparatorSpacingSize, TextDisplayBuilder, } from 'discord.js';
export function buildPanelPayload(accentColor, blocks) {
    const container = new ContainerBuilder().setAccentColor(accentColor);
    blocks.forEach((block, index) => {
        if (index > 0) {
            container.addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small));
        }
        container.addTextDisplayComponents(new TextDisplayBuilder().setContent(block));
    });
    return { components: [container], flags: MessageFlags.IsComponentsV2 };
}
//# sourceMappingURL=panel-builder.js.map