import { create } from 'zustand';
import { useLanguageStore } from './languageStore';
import { sessionIdentity } from '../i18n/core';

type SessionState = {
  sessionInfo: any;
  setSessionInfo: (sessionInfo: any) => void;
};

export const useSessionStore = create<SessionState>((set) => ({
  sessionInfo: {},
  setSessionInfo: (sessionInfo) => {
    if (!sessionIdentity(sessionInfo)) useLanguageStore.getState().reset();
    set({ sessionInfo });
  },
}));
