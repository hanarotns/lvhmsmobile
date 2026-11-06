import { trMsg, useLanguageVersion } from '@/src/i18n';
import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Image, StyleSheet, TouchableOpacity, View } from 'react-native';

import { useEmpStore } from '@/src/stores/empStore';
import { useLoginStore } from '@/src/stores/loginStore';
import { useSessionStore } from '@/src/stores/sessionStore';

import {
  Icon,
  KeyboardAwareScrollView,
  LVButton,
  LVLoadingIndicator,
  LVModal,
  LVProfileImage,
  LVRadioButton,
  LVStyles,
  SafeAreaView,
  Text,
  TextField,
} from '@/src/components';
import { Fetch, Util } from '@/src/lib';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  RouteProp,
  useIsFocused,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import * as Action from './Action';
import AuthScreen from './AuthScreen';

type UserInfo = {
  F_USER_LANG?: string;
  [key: string]: any;
};

type RootStackParamList = {
  DetailScreen: undefined;
};
type DetailScreenRouteProp = RouteProp<RootStackParamList, 'DetailScreen'>;

const ETC010201 = () => {
  useLanguageVersion();
  const route = useRoute<DetailScreenRouteProp>();
  const movingScreen = useNavigation();
  const isFocused = useIsFocused();
  const loginInfo = useLoginStore((state) => state.loginInfo);
  const setLoginInfo = useLoginStore((state) => state.setLoginInfo);
  const sessionInfo = useSessionStore((state) => state.sessionInfo);
  const setSessionInfo = useSessionStore((state) => state.setSessionInfo);
  const empInfo = useEmpStore((state) => state.empInfo);
  const setEmpInfo = useEmpStore((state) => state.setEmpInfo);
  const isPassCompany = empInfo?.SECOND_AUTH_YN === 'N';

  const [loading, setLoading] = useState(true);

  const [userInfo, setUserInfo] = useState<UserInfo>({});
  const [savedLanguage, setSavedLanguage] = useState<string>();
  const savingRef = useRef(false);
  const isLanguageChanged = !!savedLanguage && !!userInfo?.F_USER_LANG && userInfo.F_USER_LANG !== savedLanguage;
  const [loginHistory, setLoginHistory] = useState([]);
  const [userCp, setUserCp] = useState('');
  const [isVisibleModal, setIsVisibleModal] = useState(false);
  const [selectedImageUri, setSelectedImageUri] = useState<string | null>(null);

  useEffect(() => {
    if (isFocused) {
      mount();
    }
  }, [isFocused]);

  const mount = async () => {
    setLoading(true);
    const payload = {};
    const res = await Action.getUserInfoNLoginHistory(payload);

    setUserInfo(res?.COM060104F1);
    setSavedLanguage(res?.COM060104F1?.F_USER_LANG ?? sessionInfo?.USER_LANG);
    setLoginHistory(res?.COM060104G1);
    setLoading(false);
  };

  const updateUserInfo = (key: keyof UserInfo, value: string) => {
    let nextValue = value;

    const nextUserInfo: UserInfo = {
      ...userInfo,
      [key]: nextValue,
    };

    setUserInfo(nextUserInfo);
  };

  /**
   * 비즈니스 로직 확인용
   * * @returns {Boolean}
   */
  const checkLogic = async () => {
    if (Util.isEmpty(userInfo)) {
      return false;
    }
    return true;
  };

  const handleSave = async () => {
    if (loading || savingRef.current) return;
    savingRef.current = true;

    try {
      const isCheck = await checkLogic();
      if (!isCheck) return;

      setLoading(true);
      const result = await Action.saveUserInfo(userInfo);
      if (result?.TYPE !== 1) return;

      if (isLanguageChanged) {
        const message = trMsg(
          'MOBILE_000659',
          '언어 설정이 저장되어 로그아웃되었습니다. 다시 로그인해주세요.',
        );
        await Fetch.logout().catch(() => undefined);
        await AsyncStorage.multiRemove(['cookie', 'token']).catch(() => undefined);
        setEmpInfo(null);
        setSessionInfo(null);
        Util.toastMsg(message, 'info');
        return;
      }

      Util.toastMsg(trMsg('MOBILE_000135', '정상적으로 저장되었습니다.'), 'info');
    } catch (error) {
      Util.toastMsg(trMsg('MOBILE_000543', '저장하지 못했습니다. 다시 시도해주세요.'), 'error');
    } finally {
      savingRef.current = false;
      setLoading(false);
    }
  };

  const handleSelectImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled) {
      setSelectedImageUri(result.assets[0].uri);
    }
  };

  return (
    <SafeAreaView edges={['bottom']} style={LVStyles.safeAreaView}>
      <View style={{ flex: 1 }}>
        <KeyboardAwareScrollView
          contentContainerStyle={{
            flexGrow: 1,
          }}
          keyboardShouldPersistTaps='handled'
          enableOnAndroid
          extraScrollHeight={150}
        >
          <View>
            <View style={styles.container}>
              <View style={{}}>
                <View style={styles.centerView}>
                  <View>
                    {selectedImageUri ? (
                      <Image
                        source={{ uri: selectedImageUri }}
                        style={styles.profileImg}
                      />
                    ) : (
                      <LVProfileImage
                        imgStyle={styles.profileImg}
                        path={empInfo?.PICTURE_PATH}
                      />
                    )}
                    <TouchableOpacity
                      style={styles.photoButton}
                      onPress={handleSelectImage}
                    >
                      <Icon name='camera-plus' color='#939DAA88' />
                    </TouchableOpacity>
                  </View>
                </View>

                <Form label={trMsg('MOBILE_000600', '법인명')} value={userInfo?.COMPANY_NAME} />
                <Form label={trMsg('MOBILE_000606', '부서명')} value={userInfo?.DEPT_NAME} />
                <Form label={trMsg('MOBILE_000043', '아이디')} value={userInfo?.F_USER_ID} />
                <Form label={trMsg('MOBILE_000607', '사원번호')} value={userInfo?.F_EMP_ID} />
                <Form
                  label={trMsg('MOBILE_000567', '이름')}
                  value={
                    userInfo?.F_USER_NAME_LOC
                      ? `${userInfo?.F_USER_NAME_LOC} ( ${userInfo?.F_USER_NAME_ENG} )`
                      : ``
                  }
                />
                <Form label={trMsg('MOBILE_000591', '직급')} value={userInfo?.POSITION_NAME} />
                <Form label={trMsg('MOBILE_000592', '직책')} value={userInfo?.DUTY_NAME} />
                <Form
                  label={trMsg('MOBILE_000585', '이메일')}
                  fieldKey='F_EMAIL'
                  value={userInfo?.F_EMAIL}
                  editType={'input'}
                  onChange={updateUserInfo}
                />
                <Form
                  label={trMsg('MOBILE_000630', '전화번호')}
                  fieldKey='F_TEL_NO'
                  value={userInfo?.F_TEL_NO}
                  editType={'input'}
                  onChange={updateUserInfo}
                />
                <Form
                  label={trMsg('MOBILE_000638', '팩스번호')}
                  fieldKey='F_FAX_NO'
                  value={userInfo?.F_FAX_NO}
                  editType={'input'}
                  onChange={updateUserInfo}
                />
                <Form
                  label={trMsg('MOBILE_000644', '휴대폰번호')}
                  fieldKey='F_USER_CP'
                  value={userInfo?.F_USER_CP}
                  editType={'userCp'}
                  isPassCompany={isPassCompany}
                  onChange={updateUserInfo}
                  setIsVisibleModal={setIsVisibleModal}
                />
                {/* 모바일에서 다국어 기능 지원하지 않으므로 주석처리 */}
                <Form
                  label={trMsg('MOBILE_000541', '언어')}
                  fieldKey='F_USER_LANG'
                  value={userInfo?.F_USER_LANG}
                  editType={'radio'}
                  onChange={updateUserInfo}
                />
                {isLanguageChanged && (
                  <Text style={styles.languageNotice}>
                    {trMsg('MOBILE_000658', '언어를 변경하고 저장하면 로그아웃됩니다. 다시 로그인해주세요.')}
                  </Text>
                )}
              </View>
            </View>
          </View>
          <View style={{ ...LVStyles.bottomButtonView }}>
            <LVButton
              title={trMsg('MOBILE_000568', '저장')}
              onPress={handleSave}
              buttonStyle={LVStyles.defaultButton}
            />
          </View>

          {isVisibleModal && (
            <LVModal
              title={trMsg('MOBILE_000496', '휴대폰번호 변경')}
              contents={<AuthScreen setUserCp={setUserCp} isPassCompany={isPassCompany} />}
              onVisible={setIsVisibleModal}
              onOk={() => {
                if (!userCp) {
                  Util.toastMsg(
                    isPassCompany
                      ? trMsg('MOBILE_000065', '휴대폰 번호 형식이 올바르지 않습니다.')
                      : trMsg('MOBILE_000412', '인증이 완료되지 않았습니다.'),
                    'info',
                  );
                  return;
                }
                updateUserInfo('F_USER_CP', userCp);
                setIsVisibleModal(false);
              }}
              buttonText={trMsg('MOBILE_000013', '변경')}
            />
          )}
        </KeyboardAwareScrollView>
      </View>

      {loading && <LVLoadingIndicator />}
    </SafeAreaView>
  );
};
export default ETC010201;

const Form = (props: any) => {
  useLanguageVersion();
  const { label, fieldKey, value, editType, onChange, setIsVisibleModal, isPassCompany = false } =
    props;

  const handleChangeUserCp = async () => {
    const fetchURL = await AsyncStorage.getItem('url');
    if (!isPassCompany && fetchURL?.indexOf('qa') !== -1) {
      Alert.alert(trMsg('MOBILE_000547', '알림'), trMsg('MOBILE_000500', 'QA환경에서는 테스트 불가합니다.'), [{ text: trMsg('MOBILE_000549', '확인') }]);
    } else {
      setIsVisibleModal(true);
    }
  };

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', height: 48 }}>
      <View style={{ width: '20%' }}>
        <Text style={styles.formLabel}>{label}</Text>
      </View>
      <View style={{ width: '80%' }}>
        {editType === 'input' && (
          <TextField
            style={styles.textFieldSt}
            autoCapitalize='none'
            onChangeValue={(p) => {
              onChange(fieldKey, p);
            }}
            value={value}
          />
        )}
        {editType === 'userCp' && (
          <View style={LVStyles.row}>
            <Text style={styles.formValue}>{value}</Text>
            <LVButton
              title={trMsg('MOBILE_000610', '수정')}
              buttonStyle={styles.button}
              onPress={handleChangeUserCp}
              textStyle={{ color: '#27A7FF' }}
            />
          </View>
        )}
        {editType === 'radio' && (
          <View
            style={{
              ...LVStyles.row,
              ...styles.radio,
            }}
          >
            <LVRadioButton
              title={trMsg('MOBILE_000654', 'KO(한국어)')}
              gubun={value === 'KO'}
              onPress={() => {
                onChange('F_USER_LANG', 'KO');
              }}
            />
            <LVRadioButton
              title={trMsg('MOBILE_000655', 'EN(영어)')}
              gubun={value === 'EN'}
              onPress={() => {
                onChange('F_USER_LANG', 'EN');
              }}
            />
          </View>
        )}
        {Util.isEmpty(editType) && (
          <Text style={styles.formValue}>{value}</Text>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  languageNotice: {
    marginTop: 8,
    color: '#D97706',
    fontSize: 13,
    lineHeight: 18,
  },
  button: {
    backgroundColor: '#FFF',
    borderColor: '#27A7FF',
    borderWidth: 1,
    padding: 10,
  },
  container: {
    marginVertical: 10,
    marginHorizontal: 20,
    marginBottom: 100,
    padding: 5,
    flex: 1,
    flexDirection: 'column',
  },
  textFieldSt: {
    width: '100%',
    marginBottom: 10,
    padding: 0,

    backgroundColor: 'transparent',
    borderColor: 'lightgray',
    borderRadius: 8,
  },
  formLabel: {
    fontWeight: '600',
    fontSize: 14,
    color: '#6A727B',
  },
  radio: {
    justifyContent: 'flex-start',
    alignItems: 'center',
  },
  formValue: {
    fontWeight: '700',
    fontSize: 14,
    color: '#373747',
  },
  profileImg: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 2,
    borderColor: '#939DAA88',
  },
  photoButton: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    backgroundColor: '#FFF',
    width: 35,
    height: 35,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 50,
    borderWidth: 2,
    borderColor: '#939DAA88',
  },
  centerView: {
    justifyContent: 'center',
    alignItems: 'center',
  },
});
