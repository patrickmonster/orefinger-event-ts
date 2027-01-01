import { getNoticeHistoryEntry } from 'controllers/notice';
import { MessageMenuInteraction } from 'interactions/message';

export const exec = async (interaction: MessageMenuInteraction, noticeId: string) => {
    const [liveId] = interaction.values;
    if (!/^\d+$/.test(noticeId) || !liveId) {
        return interaction.reply({ content: '선택한 방송 이력을 확인할 수 없습니다.', ephemeral: true });
    }

    await interaction.differ({ ephemeral: true });

    try {
        const entry = await getNoticeHistoryEntry(noticeId, liveId);
        if (!entry) {
            return interaction.reply({ content: '선택한 방송 이력을 찾을 수 없습니다.' });
        }

        const fields = [];
        if (entry.game) fields.push({ name: '카테고리', value: entry.game.slice(0, 1024) });
        if (entry.live_at) {
            fields.push({ name: '방송 시작', value: `<t:${Math.floor(new Date(entry.live_at).getTime() / 1000)}:F>` });
        }
        if (entry.end_at) {
            fields.push({ name: '방송 종료', value: `<t:${Math.floor(new Date(entry.end_at).getTime() / 1000)}:F>` });
        }

        return interaction.reply({
            embeds: [{ title: (entry.title || '방송 이력').slice(0, 256), fields }],
        });
    } catch (error) {
        console.error('방송 이력 상세 조회 실패', error);
        return interaction.reply({ content: '방송 이력을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.' });
    }
};
