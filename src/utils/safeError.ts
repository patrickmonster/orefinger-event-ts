/**
 * 로그/외부 저장용 에러 정보만 추출합니다
 *  - axios 에러의 config(요청 본문, Authorization 헤더), mysql 에러의 sql(바인딩된 값)에는
 *    토큰과 시크릿이 포함될 수 있어 원본 에러를 그대로 기록하지 않습니다
 */
export const toSafeError = (error: any) => {
    if (error === null || typeof error !== 'object') return { message: String(error) };

    const { name, code, errno, message, stack } = error;
    const isSqlError = 'sqlState' in error || 'sqlMessage' in error; // 메세지에 값이 포함될 수 있음

    return {
        name,
        code,
        errno,
        status: error.status ?? error.response?.status,
        message: isSqlError ? undefined : message,
        stack: `${stack || ''}`
            .split('\n')
            .filter(line => /^\s+at /.test(line))
            .join('\n'),
    };
};

/**
 * 에러 객체는 유지하고, 요청 정보(자격증명)만 제거합니다
 */
export const stripCredentials = <T>(error: T): T => {
    if (error !== null && typeof error === 'object')
        for (const key of ['config', 'request', 'response', 'sql']) delete (error as any)[key];
    return error;
};

/** 쿼리스트링과 웹훅 토큰을 제거한 url */
export const maskUrl = (url?: string) => url?.split('?')[0].replace(/(webhooks\/\d+\/)[^/]+/, '$1***');
