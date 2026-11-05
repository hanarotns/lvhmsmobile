import { create } from 'zustand';
import { createMessageMap, Language, MessageMap } from '../i18n/core';

type LanguageState = {
  language: Language;
  messages: MessageMap;
  version: number;
  replace: (language: Language, rows: unknown) => void;
  reset: () => void;
};

export const useLanguageStore = create<LanguageState>((set) => ({
  language: 'KO', messages: {}, version: 0,
  replace: (language, rows) => {
    set(state => ({ language, messages: createMessageMap(rows), version: state.version + 1 }));
  },
  reset: () => {
    set(state => ({ language: 'KO', messages: {}, version: state.version + 1 }));
  },
}));
