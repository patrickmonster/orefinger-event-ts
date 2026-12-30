import { randomUUID } from 'crypto';
import { ChannelType, NoticeChannel } from 'interfaces/notice';
import redis, { REDIS_KEY } from 'utils/redis';

const PENDING_FIELD = 'pending'; // 전송이 끝나지 않은 방송 표시
const DELIVERY_TTL = 60 * 60 * 24 * 7; // 7일
const LOCK_TTL = 60 * 5; // 5분 - 채널 전송마다 연장

type LiveId = string | number;

/**
 * 전송 대상 구분값 (웹훅 토큰은 포함하지 않음)
 */
export const getDeliveryId = ({ channel_id, channel_type, url }: NoticeChannel) =>
    `${channel_id}:${channel_type === ChannelType.WEBHOOK ? `${url}`.split('/')[1] : 'bot'}`;

/**
 * 방송 시작 알림의 채널별 전송 상태
 *  - pending 이 없는 방송은 전송이 끝났거나, 전송 대상이 아닌 방송
 */
export const startDelivery = async (noticeId: LiveId, liveId: LiveId) => {
    const key = REDIS_KEY.NOTICE.DELIVERY(noticeId, liveId);
    await redis.hset(key, PENDING_FIELD, '1');
    await redis.expire(key, DELIVERY_TTL);
};

export const isDeliveryPending = async (noticeId: LiveId, liveId: LiveId) =>
    (await redis.hexists(REDIS_KEY.NOTICE.DELIVERY(noticeId, liveId), PENDING_FIELD)) === 1;

export const getDelivered = async (noticeId: LiveId, liveId: LiveId) =>
    new Set(await redis.hkeys(REDIS_KEY.NOTICE.DELIVERY(noticeId, liveId)));

export const saveDelivered = async (noticeId: LiveId, liveId: LiveId, channel: NoticeChannel) =>
    redis.hset(REDIS_KEY.NOTICE.DELIVERY(noticeId, liveId), getDeliveryId(channel), '1');

export const finishDelivery = async (noticeId: LiveId, liveId: LiveId) =>
    redis.hdel(REDIS_KEY.NOTICE.DELIVERY(noticeId, liveId), PENDING_FIELD);

/**
 * 같은 알림의 동시 전송을 막습니다
 * @returns 이미 처리중인 경우 null
 */
export const lockDelivery = async (noticeId: LiveId) => {
    const key = REDIS_KEY.NOTICE.DELIVERY_LOCK(noticeId);
    const token = randomUUID();

    if ((await redis.set(key, token, 'EX', LOCK_TTL, 'NX')) !== 'OK') return null;

    // 본인이 획득한 잠금만 연장/해제
    return {
        extend: () =>
            redis.eval(
                `if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('expire', KEYS[1], ARGV[2]) end return 0`,
                1,
                key,
                token,
                LOCK_TTL
            ),
        release: () =>
            redis.eval(
                `if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) end return 0`,
                1,
                key,
                token
            ),
    };
};
