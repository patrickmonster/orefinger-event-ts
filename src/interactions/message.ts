import {
    APIActionRowComponent,
    APIMessageActionRowComponent,
    APIMessageButtonInteractionData,
    APIMessageSelectMenuInteractionData,
} from 'discord-api-types/v10';
import { join } from 'path';
import { APIMessageComponentInteraction, ComponentType, IReply } from 'plugins/discord';
import autoLoader from 'utils/autoCommand';
import { sendErrorNotFoundComponent } from 'utils/discord/interaction';
import { getCommand } from 'utils/interaction';

// 반응한 컴포넌트
export interface EventComponent {
    component: APIActionRowComponent<APIMessageActionRowComponent> | undefined;
}

export type MessageButtonInteraction = IReply &
    Omit<APIMessageComponentInteraction, 'data' | 'type'> &
    APIMessageButtonInteractionData &
    EventComponent;
export type MessageMenuInteraction = IReply &
    Omit<APIMessageComponentInteraction, 'data' | 'type'> &
    APIMessageSelectMenuInteractionData &
    EventComponent;

export type MessageInteraction = MessageButtonInteraction | MessageMenuInteraction;

const [buttons] = autoLoader(join(__dirname, 'button'), { pathTag: ' ', isLog: true });
const [menus] = autoLoader(join(__dirname, 'menu'), { pathTag: ' ', isLog: true });

const buttonComponent = getCommand<MessageButtonInteraction, string>(buttons);
const menuComponent = getCommand<MessageMenuInteraction, string>(menus);

const findComponentCommand = <T>(commands: [string, T][], customId: string) => {
    const ids = customId.startsWith('4866') ? [customId, customId.substring(4)] : [customId];
    for (const id of ids) {
        const command = commands.find(([name]) => id === name || id.startsWith(name + ' '));
        if (command) return { command, args: id.substring(command[0].length + 1).split(' ') };
    }
};

const getCustomComponent = (interaction: MessageInteraction) => {
    const {
        custom_id,
        message: { components },
    } = interaction;

    return components?.find(component =>
        component.components.find(component => 'custom_id' in component && component?.custom_id === custom_id)
    );
};

export default async (interaction: MessageInteraction) => {
    const { custom_id, component_type } = interaction;

    console.log('Component: ', custom_id); // 구버전 이벤트와 병합

    // 이벤트가 발생된 컴포넌트 Row를 가져옵니다.
    interaction.component = getCustomComponent(interaction);

    switch (component_type) {
        case ComponentType.Button:
            const button = findComponentCommand(buttonComponent, custom_id);
            return button ? button.command[1](interaction, ...button.args) : sendErrorNotFoundComponent(interaction);
        case ComponentType.StringSelect:
        case ComponentType.ChannelSelect:
        case ComponentType.UserSelect:
        case ComponentType.RoleSelect:
        case ComponentType.MentionableSelect:
            const menu = findComponentCommand(menuComponent, custom_id);
            return menu ? menu.command[1](interaction, ...menu.args) : sendErrorNotFoundComponent(interaction);
        default:
            return sendErrorNotFoundComponent(interaction);
    }
};
