import { useLanguageStore } from '../stores/languageStore';
import { Params, translate } from './core';

// React 화면은 이 훅을 사용해 메시지 교체 때 현재 화면을 다시 렌더링합니다.
export function useLanguageVersion() {
  return useLanguageStore(state => state.version);
}

// 비동기 콜백에서도 호출 시점의 서버 메시지를 사용합니다.
export function trMsg(id: string, fallback?: string, params?: Params) {
  return translate(useLanguageStore.getState().messages, id, fallback, params);
}

export function getLanguage() {
  return useLanguageStore.getState().language;
}

export function getDateLocale() {
  return getLanguage() === 'EN' ? 'en-US' : 'ko-KR';
}
