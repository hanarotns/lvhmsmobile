import React from 'react';
import { AppState } from 'react-native';
import { checkActiveSession } from '../lib/session';
import { applyPortalInitialization } from '@/src/i18n/portalSession';
import { createSignInTranslator, getSavedSignInLanguage } from '@/src/i18n/signInLanguage';

import { useEmpStore } from '@/src/stores/empStore';
import { useLoginStore } from '@/src/stores/loginStore';
import { useMenuStore } from '@/src/stores/menuStore';
import { useSessionStore } from '@/src/stores/sessionStore';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContainer } from '@react-navigation/native';
import { LVLoadingIndicator } from '../components';
import { Fetch, Util } from '../lib';
import { HomeNavigator } from './HomeNavigator';
import SignInNavigator from './SignInNavigator';

export default function RootNavigator() {
  const loginInfo = useLoginStore((state) => state.loginInfo);
  const setLoginInfo = useLoginStore((state) => state.setLoginInfo);
  const sessionInfo = useSessionStore((state) => state.sessionInfo);
  const setSessionInfo = useSessionStore((state) => state.setSessionInfo);
  const menuInfo = useMenuStore((state) => state.menuInfo);
  const setMenuInfo = useMenuStore((state) => state.setMenuInfo);
  const empInfo = useEmpStore((state) => state.empInfo);
  const setEmpInfo = useEmpStore((state) => state.setEmpInfo);
  const [loading, setLoading] = React.useState(true);

  const isLoggedIn = !Util.isEmpty(sessionInfo);

  React.useEffect(() => {
    if (!isLoggedIn) return;
    let previous = AppState.currentState;
    const subscription = AppState.addEventListener('change', next => {
      if (previous !== 'active' && next === 'active') void checkActiveSession();
      previous = next;
    });
    return () => subscription.remove();
  }, [isLoggedIn]);

  React.useLayoutEffect(() => {
    const setStorageValue = async (field) => {
      let value = await AsyncStorage.getItem(field);
      if (field == 'autoLogin' && value == null) {
        value = 'true';
      }
      if (field == 'isRememberLogin' && value == null) {
        value = 'true';
      }
      if (field == 'isPreHire' && value == null) {
        value = 'false';
      }
      return value;
    };
    setStorageValue('loginId').then((value) => {
      const loginId = value;
      setStorageValue('loginPwd').then((value) => {
        const loginPwd = value;
        setStorageValue('autoLogin').then((value) => {
          const autoLogin = value;
          setStorageValue('isRememberLogin').then((value) => {
            const isRememberLogin = JSON.parse(value);
            setStorageValue('isPreHire').then((value) => {
              const isPreHire = JSON.parse(value);
              setLoginInfo({
                ...loginInfo,
                ...{ loginId, loginPwd, autoLogin, isRememberLogin, isPreHire },
              });
            });
          });
        });
      });
    });
    setLoading(true);
    getSavedSignInLanguage().then(async (language) => {
      const trMsg = createSignInTranslator(language);
      const result = await Fetch.preCheckSignIn({
        title: trMsg('MOBILE_000547', '알림'),
        confirm: trMsg('MOBILE_000549', '확인'),
      });
      if (result?.session && loginInfo.autoLogin === 'true') {
        applyPortalInitialization(result);
      } else {
        AsyncStorage.removeItem('password');
      }
      setLoading(false);
      // SplashScreen.hide();
      // Util.initLocation(setGeo);
    });
  }, []);

  return loading ? (
    <LVLoadingIndicator
      styleIndicator={{ backgroundColor: '#28304C' }}
      styleLoading={{ borderColor: '#ffffff' }}
    />
  ) : (
    <NavigationContainer>
      {isLoggedIn ? <HomeNavigator /> : <SignInNavigator />}
    </NavigationContainer>
  );
}
