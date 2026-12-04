import AsyncStorage from '@react-native-async-storage/async-storage';
import CookieManager from '@react-native-cookies/cookies';
import { Alert } from 'react-native';
import { getLanguage, trMsg } from '../i18n';
import { useEmpStore } from '../stores/empStore';
import { useMenuStore } from '../stores/menuStore';
import { useSessionStore } from '../stores/sessionStore';

type SessionInfo = { USER_ID?: string; COMPANY_CODE?: string } | null;
type AuthGlobals = typeof globalThis & { gCookie?: string; gToken?: string };
const auth = globalThis as AuthGlobals;
type SessionContext = { session: SessionInfo; cookie?: string; token?: string };
type SessionResult = 'valid' | 'expired' | 'unknown';
type SessionResponse = {
  TYPE?: number | string;
  STATUS?: number | string;
  data?: { session?: SessionInfo };
};

export function captureSessionContext(): SessionContext {
  return { session: useSessionStore.getState().sessionInfo, cookie: auth.gCookie, token: auth.gToken };
}

function isCurrent(context: SessionContext) {
  return Boolean(context.session?.USER_ID) &&
    useSessionStore.getState().sessionInfo === context.session &&
    auth.gCookie === context.cookie && auth.gToken === context.token;
}

async function expireSession(context: SessionContext): Promise<void> {
  if (!isCurrent(context)) return;
  // 세션 초기화 시 언어 사전도 지워지므로 안내 문구를 먼저 준비합니다.
  const english = getLanguage() === 'EN';
  const title = trMsg('MOBILE_000547', english ? 'Notice' : '알림');
  const message = trMsg(
    'MOBILE_000675',
    english
      ? 'Your session has expired. You will be taken to the login screen. Please sign in again.'
      : '로그인 유지시간이 만료되어 로그인 화면으로 이동합니다. 다시 로그인해주세요.',
  );
  const confirm = trMsg('MOBILE_000549', english ? 'OK' : '확인');
  // 저장소·네이티브 쿠키 정리를 먼저 시작하고 즉시 로그인 화면으로 전환합니다.
  // 원격 로그아웃이나 저장된 로그인 ID·비밀번호 변경은 수행하지 않습니다.
  const cleanup = Promise.allSettled([
    AsyncStorage.multiRemove(['cookie', 'token']),
    CookieManager.clearAll(),
  ]);
  auth.gCookie = undefined;
  auth.gToken = undefined;
  useMenuStore.getState().setMenuInfo([]);
  useEmpStore.getState().setEmpInfo(null);
  useSessionStore.getState().setSessionInfo(null);
  // 인증 정보를 먼저 비워 같은 세션의 추가 만료 응답이 알림을 중복 표시하지 않게 합니다.
  Alert.alert(title, message, [{ text: confirm }], { cancelable: false });
  await cleanup;
}

export function classifySession(status: number, body: SessionResponse | null, expected: SessionInfo): SessionResult {
  // 세션 조회 API의 인증 거부는 로그인 복구가 필요한 상태입니다.
  if ([401, 403].includes(status)) return 'expired';
  if (status < 200 || status >= 300) return 'unknown';
  if ([200111, 200130, 403].includes(Number(body?.TYPE)) || [401, 403].includes(Number(body?.STATUS))) return 'expired';
  if (Number(body?.TYPE) === -1 || !body?.data || !Object.prototype.hasOwnProperty.call(body.data, 'session')) return 'unknown';
  const session = body.data.session;
  if (!session?.USER_ID || session.USER_ID !== expected?.USER_ID || session.COMPANY_CODE !== expected?.COMPANY_CODE) return 'expired';
  return 'valid';
}

let pending: { context: SessionContext; promise: Promise<SessionResult> } | undefined;

// 화면 포커스·앱 복귀 시에만 호출하며, 동시에 발생한 확인 요청은 하나로 합칩니다.
export function checkActiveSession(): Promise<SessionResult> {
  const context = captureSessionContext();
  if (!context.session?.USER_ID) return Promise.resolve('unknown');
  if (pending && pending.context.session === context.session &&
      pending.context.cookie === context.cookie && pending.context.token === context.token) return pending.promise;

  const promise = (async (): Promise<SessionResult> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const server = await AsyncStorage.getItem('url');
      if (!server || !isCurrent(context)) return 'unknown';
      if (!context.cookie || !context.token) {
        await expireSession(context);
        return 'expired';
      }
      await CookieManager.clearAll();
      if (!isCurrent(context)) return 'unknown';
      const response = await fetch(`${server}/api/G1E000000SVC/getInitNewPortal`, {
        method: 'POST',
        headers: {
          'X-CSRF-TOKEN': context.token,
          Accept: 'application/json',
          AJAX: 'true',
          Cookie: context.cookie,
          'User-Agent': 'okhttp/3.4.1',
          'Content-Type': 'application/json;charset=UTF-8',
        },
        credentials: 'omit',
        body: JSON.stringify({ WINS: {} }),
        signal: controller.signal,
      });
      const body = await response.json().catch(() => null);
      const result = classifySession(response.status, body, context.session);
      // 다른 계정으로 로그인하거나 서버를 바꾼 뒤 도착한 응답은 무시합니다.
      if (!isCurrent(context) || await AsyncStorage.getItem('url') !== server) return 'unknown';
      if (result === 'expired') await expireSession(context);
      return result;
    } catch {
      // 통신 장애·시간 초과·잘못된 응답으로는 로그인 상태를 지우지 않습니다.
      return 'unknown';
    } finally {
      clearTimeout(timer);
    }
  })();
  const current = { context, promise };
  pending = current;
  void promise.finally(() => { if (pending === current) pending = undefined; });
  return promise;
}

export async function handleSessionResponse(status: number, body: SessionResponse | null, context: SessionContext): Promise<boolean> {
  if (!isCurrent(context) || status >= 500) return false;
  if (status === 401 || Number(body?.TYPE) === 200130 || Number(body?.STATUS) === 401) {
    await expireSession(context);
    return true;
  }
  if (status === 403 || Number(body?.TYPE) === 403 || Number(body?.STATUS) === 403) {
    // 업무 API의 권한 부족과 세션 만료를 구분하기 위해 세션 API로 재확인합니다.
    return await checkActiveSession() === 'expired';
  }
  return false;
}
