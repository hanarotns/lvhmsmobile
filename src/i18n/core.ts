import { messageParts } from './messageParts';

export type Language = 'KO' | 'EN';
export type MessageMap = Record<string, string>;
export type Params = Record<string, unknown>;

export function parseLanguage(value: unknown): Language | null {
  return value === 'KO' || value === 'EN' ? value : null;
}

export function createMessageMap(rows: unknown): MessageMap {
  const result: MessageMap = Object.create(null);
  if (!Array.isArray(rows)) return result;
  for (const row of rows) {
    if (typeof row?.MSG_ID === 'string' && typeof row.MSG_CONTENTS === 'string' && row.MSG_CONTENTS.trim()) {
      result[row.MSG_ID] = row.MSG_CONTENTS;
    }
  }
  return result;
}

export function translate(messages: MessageMap, id: string, fallback = id, params?: Params): string {
  const partIds = Object.prototype.hasOwnProperty.call(messageParts, id) ? messageParts[id] : [id];
  // 모든 부분이 있어야 표시합니다. 일부만 등록됐을 때 잘린 문구를 노출하지 않습니다.
  const value = partIds.every(partId => Object.prototype.hasOwnProperty.call(messages, partId))
    ? partIds.map(partId => messages[partId]).join('')
    : fallback;
  return value.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    params && Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : placeholder);
}

export function sessionIdentity(session: Record<string, unknown> | null | undefined): string | null {
  return session?.USER_ID ? JSON.stringify([session.COMPANY_CODE ?? '', session.USER_ID]) : null;
}

