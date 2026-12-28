import { error as errorLog } from 'utils/logger';
import { toSafeError } from 'utils/safeError';

/**
 * 해당 프로세서가 종료되는것을 방지하기 위한 처리입니다.
 */
process.on('unhandledRejection', (err, promise) => {
    errorLog('unhandledRejection', toSafeError(err));
    console.error('unhandledRejection', toSafeError(err));
});
process.on('uncaughtException', (err, promise) => {
    errorLog('uncaughtException', toSafeError(err));
    console.error('uncaughtException', toSafeError(err));
});

process.on('SIGINT', function () {
    console.error(`=============================${process.pid}번 프로세서가 종료됨=============================`);
    process.exit();
});
