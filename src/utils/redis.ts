import { ECSState, LiveState } from 'interfaces/redis';
import Redis from 'ioredis';

const client = new Redis(`${process.env.REDIS_URL}`, {
    enableAutoPipelining: true,
});

client.on('reconnecting', () => {
    console.log('REDIS] client reconnecting...');
});
client.on('connect', () => {
    console.log('REDIS] client connected');
    client.set(`SERVER:START:${process.pid}`, new Date().toISOString(), 'EX', 60 * 60);
});

client.on('error', e => {
    console.log('REDIS] Error', e);
});

process.on('SIGINT', function () {
    client.set(`SERVER:STOP:${process.pid}`, new Date().toISOString(), 'EX', 60 * 60);
    client.disconnect();
});

export default client;

export const saveRedis = (key: string, value: any, expire = 60 * 60 * 1) => {
    return client.set(key, JSON.stringify(value), 'EX', expire);
};
const cacheKey = (key: string) => `cache:${key}`;

export const cacheRedis = (key: string, value: any, expire = 60 * 60 * 1) => {
    return client.set(cacheKey(key), JSON.stringify(value), 'EX', expire);
};

export const catchRedis = async <T>(key: string, callback: () => Promise<T>, expire = 60 * 60 * 1) => {
    const data = await client.get(key);

    if (data) return JSON.parse(data) as T;

    const result = await callback();

    await saveRedis(key, result, expire);
    console.log('REDIS] catchRedis', key, result);

    return result;
};

////////////////////////////////////////////////////////////////////////////////////////

interface State {
    revision: string;
    id: string;
    user: number;
}

export const getFreeChatServer = async () => {
    const keys = await client.keys(cacheKey(`chat:${process.env.ECS_REVISION}:*`));

    if (!keys || keys.length < 0) {
        return process.env.ECS_PK;
    }

    const datas = (await client.mget(keys)) as string[];
    const { id } = datas.reduce(
        (prev, curr) => {
            const data = JSON.parse(curr) as State;
            return prev.user > data.user ? data : prev;
        },
        { user: 999999, revision: process.env.ECS_REVISION, id: process.env.ECS_PK }
    );

    return id || process.env.ECS_PK;
};

export const REDIS_KEY = {
    API: {
        SEARCH_USER: (id: string) => `api:search:user:${id}`,
        ATTACH_LIVE: (liveId: string | number, id: string) => `api:attach:live:${liveId}:${id}`,
        HISTORY_LIVE: (liveId: string | number) => `api:history:live:${liveId}`,
        CHZZK_POST: (id: string) => `api:chzzk:post:${id}`,
        AFREECA_POST: (id: string) => `api:afreeca:post:${id}`,
        CIME_POST: (id: string) => `api:cime:post:${id}`,
        CHZZK_LIVE_STATE: (id: string) => `api:chzzk:live:state:${id}`,
        MAIN_TOTAL: 'api:main:total',
        MAIN_NOTICE: 'api:main:notice',

        // 통계
        CHANNEL_HISTORY_LIVE: (channelId: string) => `api:channel:history:live:${channelId}`,
    },
    DISCORD: {
        GUILD_CHANNELS: (id: string) => `discord:channels:${id}`,
        GUILD_INVITES: (id: string) => `discord:invites:${id}`,
        CHANNELS: (id: string) => `discord:channel:${id}`,
        GUILD_EMOJIS: (id: string) => `discord:emojis:${id}`,
        GUILD_ROLES: (id: string) => `discord:roles:${id}`,
        USER: (id: string) => `discord:user:${id}`,
        GUILD: (id: string) => `discord:guild:me:${id}`,
        LAST_MESSAGE: (id: string) => `discord:last:message:${id}`,
        ANSWER_MESSAGE: (channlId: string, messageId: string) => `discord:answer:message:${channlId}:${messageId}`,
    },
    NOTICE: {
        DELIVERY: (noticeId: string | number, liveId: string | number) => `notice:delivery:${noticeId}:${liveId}`,
        DELIVERY_LOCK: (noticeId: string | number) => `notice:delivery:lock:${noticeId}`,
    },
    SQL: {
        SELECT: (queryKey: string | number) => `sql:select:${queryKey}`,
    },
    CHAT: {
        CHZZK: (id: string) => `chat:chzzk:${id}`,
    },
    SUBSCRIBE: {
        LIVE_STATE: (state: LiveState) => `subscribe:live:${state}`,
        ECS_CHAT_STATE: (state: ECSState) => `subscribe:ecs:chat:${state}`,
    },
};
