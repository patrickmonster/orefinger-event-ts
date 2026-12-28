/**
 * 회귀 테스트 - npm test
 * 외부 서비스(DB, Discord 등)에 연결하지 않고 한번만 실행됩니다.
 */
import assert from 'assert/strict';
import mysql from 'mysql2/promise';
import net from 'net';
import test from 'node:test';

net.Socket.prototype.connect = () => {
    throw new Error('테스트에서는 외부에 연결할 수 없습니다.');
};

// 모의 DB - 등록되지 않은 쿼리는 실패 처리
const db = {
    orders: {} as Record<string, { auth_id: string; point: number; use_yn: 'Y' | 'N' }>,
    files: {} as Record<string, { auth_id: string; use_yn: 'Y' | 'N' }>,
    points: [] as number[],
    transaction: [] as string[],
};

const execute = async (sql: string, params: any[]) => {
    if (sql.startsWith('UPDATE auth_point_shop_order')) {
        const order = db.orders[params[0]];
        if (order?.use_yn !== 'Y') return [{ affectedRows: 0 }];
        order.use_yn = 'N';
        return [{ affectedRows: 1 }];
    }
    if (sql.startsWith('SELECT * FROM auth_point_shop_order')) return [[db.orders[params[0]]].filter(Boolean)];
    if (sql.startsWith('SELECT func_add_point')) {
        db.points.push(params[0][1]);
        return [[{ point: 0 }]];
    }
    if (sql.startsWith('UPDATE file_cdn')) {
        const [idx, auth_id] = params;
        const file = db.files[idx];
        if (file?.use_yn !== 'Y' || file.auth_id !== auth_id) return [{ affectedRows: 0 }];
        file.use_yn = 'N';
        return [{ affectedRows: 1 }];
    }
    throw new Error(`모의 DB에 없는 쿼리입니다: ${sql}`);
};

(mysql as any).createPool = () => ({
    on: () => {},
    getConnection: async () => ({
        query: execute,
        beginTransaction: async () => db.transaction.push('begin'),
        commit: async () => db.transaction.push('commit'),
        rollback: async () => db.transaction.push('rollback'),
        release: () => {},
    }),
});

test('calTo - 값이 있는 경우에만 조건을 추가한다', async () => {
    const { calTo } = await import('utils/database');

    assert.equal(calTo('AND p.bord_id = ?', 2), 'AND p.bord_id = 2');
    assert.equal(calTo('AND p.bord_id = ?', undefined), '-- calTo');
});

test('cancelOrder - 주문은 한번만 환불된다', async () => {
    const { cancelOrder } = await import('controllers/point');
    db.orders['1'] = { auth_id: '10', point: 500, use_yn: 'Y' };

    assert.deepEqual((await Promise.all([cancelOrder('1'), cancelOrder('1')])).sort(), [false, true]);
    assert.equal(await cancelOrder('없는 주문'), false);
    assert.deepEqual(db.points, [500]);
    assert.ok(db.transaction.includes('begin'));
});

test('deleteFile - 본인의 파일만 삭제한다', async () => {
    const { deleteFile } = await import('controllers/CDN/file');
    db.files['7'] = { auth_id: '10', use_yn: 'Y' };

    assert.equal((await deleteFile('7', '99')).affectedRows, 0);
    assert.equal((await deleteFile('7', '10')).affectedRows, 1);
    assert.equal((await deleteFile('7', '10')).affectedRows, 0);
});
