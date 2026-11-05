import { useLanguageStore } from '../stores/languageStore';
import { useMenuStore } from '../stores/menuStore';
import { useSessionStore } from '../stores/sessionStore';
import { parseLanguage, sessionIdentity } from './core';

export type PortalData = {
  session?: Record<string, unknown> | null;
  message?: unknown;
  hMenu?: unknown;
};

export function applyPortalInitialization(data: PortalData | null | undefined): boolean {
  if (!data?.session || !sessionIdentity(data.session)) return false;
  const language = parseLanguage(data.session.USER_LANG);
  if (!language || !Array.isArray(data.message)) return false;
  // 응답 검증이 끝난 후 현재 언어의 사전을 통째로 교체합니다. 이전 언어 키를 섞지 않습니다.
  useLanguageStore.getState().replace(language, data.message);
  useMenuStore.getState().setMenuInfo(Array.isArray(data.hMenu) ? data.hMenu : []);
  useSessionStore.getState().setSessionInfo(data.session);
  return true;
}
