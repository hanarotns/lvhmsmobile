import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  SignInLanguageProvider,
  useSignInLanguage,
} from '@/src/i18n/signInLanguage';
import React from 'react';
import LVHeaderInfo from '../components/LVHeaderInfo';
import LVLoadingIndicator from '../components/LVLoadingIndicator';
import SignIn from '../screens/SignIn';
import SGN010101 from '../screens/SignIn/SGN010101';
import SGN010201 from '../screens/SignIn/SGN010201';
import SGN030101 from '../screens/SignIn/SGN030101';
import type { SignInStackParamList } from './types';

const Stack = createNativeStackNavigator<SignInStackParamList>();

function SignInStack() {
  const { trMsg } = useSignInLanguage();
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: true,
        headerRight: () => <LVHeaderInfo />,
      }}
    >
      <Stack.Screen
        name='SignIn'
        component={SignIn}
        options={{ title: trMsg('MOBILE_000089', '로그인'), headerShown: false }}
      />
      <Stack.Screen
        name='SGN010101'
        component={SGN010101}
        options={{ title: trMsg('MOBILE_000060', '회원가입') }} // 약관동의
      />
      <Stack.Screen
        name='SGN010201'
        component={SGN010201}
        options={{ title: trMsg('MOBILE_000060', '회원가입') }} // 회원정보입력
      />
      <Stack.Screen
        name='SGN030101'
        component={SGN030101}
        options={{ title: trMsg('MOBILE_000036', '비밀번호 찾기') }}
      />
    </Stack.Navigator>
  );
}

export default function SignInNavigator() {
  return (
    <SignInLanguageProvider fallback={<LVLoadingIndicator />}>
      <SignInStack />
    </SignInLanguageProvider>
  );
}
