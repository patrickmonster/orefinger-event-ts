import giveRoleAndNick from 'components/giveRoleAndNick';
import { tokens } from 'controllers/auth';
import { MessageMenuInteraction } from 'interactions/message';

export const exec = async (interaction: MessageMenuInteraction, typeId: string) => {
    const { values: [selectedUserId], guild_id, member } = interaction;
    const authId = member?.user.id;
    if (!guild_id || !authId || !selectedUserId || !/^\d+$/.test(typeId)) {
        return interaction.reply({ content: '이 서버에서 인증을 다시 시작해 주세요.', ephemeral: true });
    }

    await interaction.differ({ ephemeral: true });

    try {
        const accounts = await tokens(authId, Number(typeId));
        const account = accounts.find(({ user_id }) => user_id === selectedUserId);
        if (!account) {
            return interaction.reply({ content: '연결된 계정을 찾을 수 없습니다. 인증을 다시 시작해 주세요.' });
        }

        await giveRoleAndNick(interaction, {
            guild_id,
            auth_id: authId,
            user_id: account.user_id,
            nick: account.name,
            type: typeId,
        });
    } catch (error) {
        console.error('인증 계정 선택 실패', error);
        return interaction.reply({ content: '인증을 완료하지 못했습니다. 잠시 후 다시 시도해 주세요.' });
    }
};

export default { alias: ['select rules'] };
