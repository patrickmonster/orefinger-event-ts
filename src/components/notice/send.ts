import { deleteNoticeChannel } from 'controllers/notice';
import { ChannelType as ChannelMessageType, NoticeChannelHook, OriginMessage } from 'interfaces/notice';
import { openApi } from 'utils/discordApiInstance';
import { toSafeError } from 'utils/safeError';
import { messageCreate, postDiscordMessage } from '../discord';

const ERROR = (...e: any) => {
    console.error(__filename, ' Error: ', ...e);
};

/**
 * 채널별 전송 결과
 *  - rejected : 권한 없음, 삭제된 채널 등 재시도해도 실패하는 요청
 *  - failed : 네트워크, 5xx, 429 등 재시도가 필요한 요청
 */
export type SendResult = 'sent' | 'rejected' | 'failed';

const getFailResult = (e: any, channel_type: ChannelMessageType): SendResult => {
    const status = e.status ?? e.response?.status;
    // 봇 토큰 문제는 채널과 무관하므로 재시도 대상
    if (status === 401 && channel_type === ChannelMessageType.TEXT) return 'failed';
    return status >= 400 && status < 500 && ![408, 429].includes(status) ? 'rejected' : 'failed';
};

/**
 * 각 채널 별로 메세지를 전송합니다
 * @param channels
 * @param isTest
 * @param onResult 채널 전송 직후 호출
 */
export const sendMessageByChannels = async (
    channels: NoticeChannelHook[],
    isTest = false,
    onResult?: (channel: NoticeChannelHook, result: SendResult) => Promise<void>
) => {
    const messages: OriginMessage[] = [];
    for (const channel of channels) {
        const { channel_id, url, notice_id, message, channel_type } = channel;
        let result: SendResult = 'sent';
        let originMessage;
        let targetUrl = url;
        console.log('sendMessageByChannels', channel_type);

        switch (channel_type) {
            case ChannelMessageType.TEXT: {
                originMessage = await messageCreate(channel_id, message).catch(e => {
                    result = getFailResult(e, channel_type);
                    if ([10003, 50001 /* , 50013 */].includes(e.code)) {
                        deleteNoticeChannel(notice_id, channel_id).catch(e => {
                            ERROR('DeleteChannel', toSafeError(e));
                        });
                    } else ERROR(toSafeError(e));
                });
                break;
            }
            case ChannelMessageType.WEBHOOK:
                // 훅 발송
                originMessage = await postDiscordMessage(`/${url}`, message).catch(e => {
                    result = getFailResult(e, channel_type);
                    ERROR(toSafeError(e));
                    if ([10003, 50001].includes(e.code)) {
                        deleteNoticeChannel(notice_id, channel_id).catch(e => {
                            ERROR('DeleteChannel', toSafeError(e));
                        });
                    }
                });
                break;
        }

        if (originMessage && originMessage?.id) {
            messages.push({
                url: `${targetUrl || ''}`,
                message: originMessage,
                id: originMessage.id,
                channel_type,
            });
        }

        if (onResult) await onResult(channel, result);
    }

    if (!isTest && messages[0]) {
        const { embeds } = messages[0].message;
        openApi
            .post(`${process.env.WEB_HOOK_URL}`, {
                content: `${channels[0].notice_id}]${messages.length}개 채널에 알림이 전송되었습니다.`,
                embeds: embeds,
            })
            .catch(e => ERROR('WebHook', toSafeError(e)));
    }

    return messages;
};
