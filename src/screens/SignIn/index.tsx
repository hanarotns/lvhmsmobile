import type { Language } from '@/src/i18n/core';
import { applyPortalInitialization } from '@/src/i18n/portalSession';
import { useSignInLanguage } from '@/src/i18n/signInLanguage';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Platform,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';

import { useEmpStore } from '@/src/stores/empStore';
import { useLoginStore } from '@/src/stores/loginStore';
import { useMenuStore } from '@/src/stores/menuStore';
import { useSessionStore } from '@/src/stores/sessionStore';
import AsyncStorage from '@react-native-async-storage/async-storage';

import * as icon from '@/src/assets/images';
import {
  KeyboardAwareScrollView,
  LVButton,
  LVCheckBox,
  LVLoadingIndicator,
  LVModal,
  LVRadioButton,
  LVSelectBox,
  LVStyles,
  SafeAreaView,
  ShowPasswordIcon,
  Terms,
  Text,
  TextField,
} from '@/src/components';
import { Util } from '@/src/lib';
import env from '@/src/lib/env';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Action from './Action';

const envConfig = env();
const fetchURL = envConfig.fetchURL;
const fetchQaURL = envConfig.fetchQaURL;
const signInLanguageOptions: { DT_CODE: Language; LOC_VALUE: string }[] = [
  { DT_CODE: 'KO', LOC_VALUE: '한국어' },
  { DT_CODE: 'EN', LOC_VALUE: 'English' },
];

const SignIn = ({ navigation }) => {
  const movingScreen = useNavigation();
  const [loading, setLoading] = useState(true);
  const { language, changeLanguage, trMsg } = useSignInLanguage();

  const loginInfo = useLoginStore((state) => state.loginInfo);
  const setLoginInfo = useLoginStore((state) => state.setLoginInfo);
  const sessionInfo = useSessionStore((state) => state.sessionInfo);
  const setSessionInfo = useSessionStore((state) => state.setSessionInfo);
  const menuInfo = useMenuStore((state) => state.menuInfo);
  const setMenuInfo = useMenuStore((state) => state.setMenuInfo);
  const empInfo = useEmpStore((state) => state.empInfo);
  const setEmpInfo = useEmpStore((state) => state.setEmpInfo);
  const [url, setUrl] = useState(fetchURL);
  const [urlFinal, setUrlFinal] = useState(fetchURL);

  const [visiblePwd, setVisiblePwd] = useState(false);
  const [visibleTerms, setVisibleTerms] = useState(false);
  const [visibleServerChange, setVisibleServerChange] = useState(false);
  const [loginError, setLoginError] = useState('');

  // 비동기 실행
  useEffect(() => {
    setLoading(false);
    mount();
  }, []);

  const mount = async () => {
    await AsyncStorage.setItem('url', fetchURL);
    const version = Constants.expoConfig?.version ?? '-';
    const deviceInfo = {
      deviceId:
        Platform.OS === 'android'
          ? Application.getAndroidId()
          : await Application.getIosIdForVendorAsync(),
      modelName: Device.modelName,
      osName: Device.osName,
      osVersion: Device.osVersion,
      deviceType: Device.deviceType ? 'Y' : 'N',
      isDevice: Device.isDevice,
      appVersion: version,
    };
    await AsyncStorage.setItem('deviceInfo', JSON.stringify(deviceInfo));
    await AsyncStorage.setItem('deviceId', deviceInfo?.deviceId);
  };

  const signIn = async () => {
    // 비즈니스 체크로직
    if (!loginInfo.loginId) {
      Util.toastMsg(trMsg('MOBILE_000351', '아이디를 입력해주세요.'), 'info');
      return;
    }
    if (!loginInfo.loginPwd) {
      Util.toastMsg(trMsg('MOBILE_000299', '비밀번호를 입력해주세요.'), 'info');
      return;
    }

    setLoading(true);
    const result = await Action.checkPendingSignupRequestM({
      OPEN_API_YN: 'Y',
      USER_ID: loginInfo.loginId,
    });
    if (result?.CNT >= 1) {
      setLoading(false);
      return Alert.alert(
        trMsg('MOBILE_000547', '알림'),
        trMsg('MOBILE_000338', '승인 대기중인 계정입니다.'),
        [{ text: trMsg('MOBILE_000549', '확인') }],
      );
    }
    Action.signIn(loginInfo, {
      invalidCredentials: trMsg(
        'MOBILE_000534',
        '아이디와 비밀번호를 확인해주세요.',
      ),
      networkTitle: trMsg('MOBILE_000127', '인터넷 연결 확인'),
      confirm: trMsg('MOBILE_000549', '확인'),
      notice: trMsg('MOBILE_000547', '알림'),
    }).then((data) => {
      if (data) {
        applyPortalInitialization(data);

        // 로그인 id, pwd 지우기
        if (!loginInfo?.isRememberLogin) {
          setLoginInfo({ ...loginInfo, ...{ loginId: '', loginPwd: '' } });
          AsyncStorage.setItem('loginId', '');
          AsyncStorage.setItem('loginPwd', '');
        }
      }
      if (data?.code !== 200) {
        setLoginError(data?.serviceResponseCode?.message);
      }
      setLoading(false);
    });
    return null;
  };

  const onChangeValue = (value, field) => {
    setLoginInfo({ ...loginInfo, ...{ [field]: value } });
  };

  const onConfirm = () => {
    setVisibleTerms(!visibleTerms);
  };

  const handleChange = async () => {
    setUrlFinal(url);
    await AsyncStorage.setItem('url', url);
    setVisibleServerChange(!visibleServerChange);
  };

  return loading ? (
    <LVLoadingIndicator />
  ) : (
    <>
      <SafeAreaView style={styles.safeAreaView}>
        <View style={styles.header}>
          <LVSelectBox
            data={signInLanguageOptions}
            value={language}
            onChange={changeLanguage}
            style={styles.languageSelect}
            accessoryLeft={() => (
              <Ionicons
                name='globe-outline'
                size={16}
                color='#65758B'
                style={{ marginRight: 6 }}
                accessible={false}
              />
            )}
          />
        </View>
        <KeyboardAwareScrollView
          contentContainerStyle={{
            flexGrow: 1,
          }}
          keyboardShouldPersistTaps='handled'
          enableOnAndroid
          extraScrollHeight={20}
        >
          <View style={{ height: 128 }} />
          <TouchableOpacity
            onPress={() => {
              setVisibleServerChange(true);
            }}
          >
            {urlFinal === fetchURL ? (
              <Image
                source={icon.ico_logo_lvhms}
                resizeMode={'contain'}
                style={styles.logobox}
              />
            ) : (
              <Image
                source={icon.ico_logo_lvhms_beta}
                resizeMode={'contain'}
                style={styles.logobox}
              />
            )}
          </TouchableOpacity>
          <View style={styles.container}>
            <TextField
              placeholder={trMsg('MOBILE_000043', '아이디')}
              placeholderTextColor='#999FA8'
              style={styles.textFieldSt}
              autoCapitalize={'none'}
              onChangeValue={(value) => onChangeValue(value, 'loginId')}
              value={loginInfo.loginId}
            />
            <TextField
              placeholder={trMsg('MOBILE_000094', '비밀번호')}
              placeholderTextColor='#999FA8'
              style={styles.textFieldSt}
              autoCapitalize={'none'}
              onChangeValue={(value) => onChangeValue(value, 'loginPwd')}
              secureTextEntry={!visiblePwd}
              value={loginInfo.loginPwd}
              accessoryRight={
                <ShowPasswordIcon
                  color={'black'}
                  visiblePwd={visiblePwd}
                  setVisible={setVisiblePwd}
                />
              }
            />
            <View style={styles.subContainer}>
              <LVCheckBox
                label={trMsg('MOBILE_000189', '간편로그인')}
                value={loginInfo.isRememberLogin}
                onChange={(value) => onChangeValue(value, 'isRememberLogin')}
              />
              {/* <LVCheckBox
                label='입사지원'
                value={loginInfo.isPreHire}
                onChange={(value) => onChangeValue(value, 'isPreHire')}
              /> */}
            </View>
            <LVButton
              title={trMsg('MOBILE_000089', '로그인')}
              onPress={signIn}
              buttonStyle={{ backgroundColor: '#27A7FF' }}
            />
            <View style={{ ...LVStyles.row }}>
              <LVButton
                title={trMsg('MOBILE_000060', '회원가입')}
                onPress={() => {
                  movingScreen.navigate('SGN010101');
                }}
                textStyle={{ color: 'gray', fontWeight: '400' }}
                buttonStyle={{
                  backgroundColor: 'transparent',
                  paddingHorizontal: 0,
                }}
              />
              <LVButton
                title={trMsg('MOBILE_000036', '비밀번호 찾기')}
                onPress={() => {
                  movingScreen.navigate('SGN030101');
                }}
                textStyle={{ color: 'gray', fontWeight: '400' }}
                buttonStyle={{
                  backgroundColor: 'transparent',
                  paddingHorizontal: 0,
                }}
              />
            </View>
            <Text style={[styles.errorText]}>{loginError}</Text>
            <View
              style={{
                ...LVStyles.bottomButtonView,
                justifyContent: 'center',
                alignItems: 'center',
              }}
            >
              <TouchableOpacity onPress={onConfirm}>
                <Text>{trMsg('MOBILE_000399', '이용약관/개인정보 확인')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAwareScrollView>
        {visibleTerms && (
          <Terms
            onConfirm={onConfirm}
            english={language === 'EN'}
            title={trMsg('MOBILE_000355', '약관동의')}
            useTitle={trMsg('MOBILE_000123', '이용약관')}
            privacyTitle={trMsg('MOBILE_000079', '개인정보이용')}
            locationTitle={trMsg('MOBILE_000120', '위치기반서비스이용 동의')}
            confirmLabel={trMsg('MOBILE_000549', '확인')}
          />
        )}
      </SafeAreaView>
      {visibleServerChange && (
        <LVModal
          title={trMsg('MOBILE_000318', '서버 변경')}
          buttonText={trMsg('MOBILE_000568', '저장')}
          titleIcon={icon.ico_warning}
          contents={
            <ServerChangeModal
              value={url}
              productionTitle={trMsg('MOBILE_000388', '운영')}
              onChange={(e) => {
                setUrl(e);
              }}
            />
          }
          onVisible={setVisibleServerChange}
          onOk={handleChange}
        />
      )}
    </>
  );
};
export default SignIn;

const ServerChangeModal = (props: any) => {
  const { value, onChange, productionTitle } = props;
  return (
    <View>
      <LVRadioButton
        title={productionTitle}
        gubun={value === fetchURL}
        onPress={() => {
          onChange(fetchURL);
        }}
      />
      <View style={{ height: 8 }} />
      <LVRadioButton
        title='QA'
        gubun={value === fetchQaURL}
        onPress={() => {
          onChange(fetchQaURL);
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  safeAreaView: {
    flex: 1,
    backgroundColor: '#F0F2F6',
  },
  autoLogin: {
    marginRight: 20,
    alignSelf: 'flex-end',
    alignItems: 'center',
    flexDirection: 'row',
    marginBottom: 5,
    marginTop: 15,
  },
  indicator: {
    flex: 1,
    backgroundColor: '#28304C',
    justifyContent: 'center',
    alignItems: 'center',
  },
  button: {
    margin: 2.5,
    height: 50,
    width: 100,
  },
  buttonBox: {
    justifyContent: 'center',
    flexDirection: 'row',
  },
  logobox: {
    width: 197,
    height: 59,
    alignItems: 'center',
    alignSelf: 'center',
  },
  loginbox: {
    padding: 5,
  },
  container: {
    margin: 50,
    padding: 5,
    flex: 1,
    flexDirection: 'column',
  },
  subContainer: {
    height: 25,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginBottom: 12,
  },
  textFieldSt: {
    width: '100%',
    marginBottom: 12,
    backgroundColor: '#27A7FF17',
    borderColor: '#27A7FF',
    borderRadius: 8,
  },
  inputIdContainer: {
    width: '70%',
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
  },
  buttonLogin: {
    width: '100%',
    height: 50,
    backgroundColor: '#27A7FF',
    // bluecolor.basicWhiteColorTrans,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 18,
    color: '#FFFFFF',
    // bluecolor.basicBlueFontColor,
    fontWeight: 'bold',
  },
  errorText: {
    color: '#FF9294',
    fontWeight: '800',
    fontSize: 20,
    height: 30,
  },
  header: {
    ...LVStyles.row,
    minHeight: 40,
    justifyContent: 'flex-end',
    paddingHorizontal: 24,
  },
  languageSelect: {
    width: 144,
  },
});
