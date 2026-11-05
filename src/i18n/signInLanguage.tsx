import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { parseLanguage, translate, type Language, type Params } from './core';
import { signInMessages } from './signInMessages';

const storageKey = 'signInLanguage';

const SignInLanguageContext = createContext<{
  language: Language;
  changeLanguage: (language: Language) => void;
  trMsg: (id: string, fallback: string, params?: Params) => string;
} | null>(null);

export async function getSavedSignInLanguage(): Promise<Language> {
  const value = await AsyncStorage.getItem(storageKey).catch(() => null);
  return parseLanguage(value) ?? 'KO';
}

export function createSignInTranslator(language: Language) {
  return (id: string, fallback: string, params?: Params) =>
    translate(signInMessages[language], id, fallback, params);
}

export function SignInLanguageProvider({ children, fallback }: {
  children: ReactNode;
  fallback: ReactNode;
}) {
  const [language, setLanguage] = useState<Language>('KO');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    getSavedSignInLanguage().then((value) => {
      if (!active) return;
      setLanguage(value);
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const changeLanguage = (value: Language) => {
    setLanguage(value);
    AsyncStorage.setItem(storageKey, value).catch(() => {});
  };

  if (!ready) return <>{fallback}</>;

  return (
    <SignInLanguageContext.Provider
      value={{ language, changeLanguage, trMsg: createSignInTranslator(language) }}
    >
      {children}
    </SignInLanguageContext.Provider>
  );
}

export function useSignInLanguage() {
  const context = useContext(SignInLanguageContext);
  if (!context) throw new Error('SignInLanguageProvider is required');
  return context;
}
