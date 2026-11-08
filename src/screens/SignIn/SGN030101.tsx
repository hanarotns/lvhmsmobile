import { useSignInLanguage } from '@/src/i18n/signInLanguage';
import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import {
  KeyboardAwareScrollView,
  LVButton,
  LVLoadingIndicator,
  LVRadioButton,
  LVStyles,
  SafeAreaView,
  Text,
  TextField,
} from '@/src/components';
import { Util } from '@/src/lib';
import { useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { SignInStackParamList } from '@/src/navigation/types';
import * as Action from './Action';

type MemberInfo = {
  id: string;
  name: string;
  phoneNumber: string;
  email: string;
  authCode: string;
  pw: string;
  pwChk: string;
};

type AuthMethod = 'phone' | 'email';

type ValidationErrors = Partial<Record<keyof MemberInfo, string>>;
type TouchedFields = Partial<Record<keyof MemberInfo, boolean>>;

const phoneRegex = /^01[0-9]\d{7,8}$/;
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const pwRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,16}$/;

const SGN030101 = ({ navigation }: NativeStackScreenProps<SignInStackParamList, 'SGN030101'>) => {
  const { trMsg } = useSignInLanguage();
  const isFocused = useIsFocused();
  const [loading, setLoading] = useState(true);

  const visiblePwd = false;
  const [memberInfo, setMemberInfo] = useState<MemberInfo>({
    id: '',
    name: '',
    phoneNumber: '',
    email: '',
    authCode: '',
    pw: '',
    pwChk: '',
  });
  const [authMethod, setAuthMethod] = useState<AuthMethod>('phone');
  const contactField = authMethod === 'phone' ? 'phoneNumber' : 'email';
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [touched, setTouched] = useState<TouchedFields>({});
  const [isAuthRequested, setIsAuthRequested] = useState(false);
  const [isAuthVerified, setIsAuthVerified] = useState(false);
  const [authMessage, setAuthMessage] = useState('');

  useEffect(() => {
    if (isFocused) {
      setLoading(false);
    }
  }, [isFocused]);

  const getPwStrength = (value: string) => {
    if (!value) {
      return '';
    }

    let score = 0;

    if (value.length >= 8) score += 1;
    if (/[a-z]/.test(value)) score += 1;
    if (/[A-Z]/.test(value)) score += 1;
    if (/\d/.test(value)) score += 1;
    if (/[^A-Za-z0-9]/.test(value)) score += 1;

    if (score <= 2) return trMsg('MOBILE_000111', '약함');
    if (score <= 4) return trMsg('MOBILE_000093', '보통');
    return trMsg('MOBILE_000074', '강함');
  };

  const validateField = (
    key: keyof MemberInfo,
    value: string,
    nextMemberInfo?: MemberInfo,
  ) => {
    const target = nextMemberInfo ?? memberInfo;

    switch (key) {
      case 'id':
        if (!value) {
          return trMsg('MOBILE_000350', '아이디를 입력하세요.');
        }
        return '';

      case 'name':
        if (!value.trim()) {
          return trMsg('MOBILE_000121', '이름을 입력하세요.');
        }
        return '';

      case 'phoneNumber':
        if (authMethod !== 'phone') return '';
        if (!value) {
          return trMsg('MOBILE_000024', '휴대폰 번호를 입력하세요.');
        }
        if (!phoneRegex.test(value)) {
          return trMsg('MOBILE_000065', '휴대폰 번호 형식이 올바르지 않습니다.');
        }
        return '';

      case 'email':
        if (authMethod !== 'email') return '';
        if (!value.trim()) {
          return trMsg('MOBILE_000662', '이메일을 입력하세요.');
        }
        if (!emailRegex.test(value.trim())) {
          return trMsg('MOBILE_000397', '이메일 형식이 올바르지 않습니다.');
        }
        return '';

      case 'authCode':
        if (!isAuthRequested) {
          return '';
        }
        if (!value) {
          return trMsg('MOBILE_000126', '인증번호를 입력하세요.');
        }
        if (value.length !== 6) {
          return trMsg('MOBILE_000125', '인증번호 6자리를 입력하세요.');
        }
        return '';

      case 'pw':
        if (!isAuthRequested) {
          return '';
        }
        if (!value) {
          return trMsg('MOBILE_000315', '새 비밀번호를 입력하세요.');
        }
        if (!pwRegex.test(value)) {
          return trMsg(
            'MOBILE_000031',
            '대/소문자, 숫자, 특수문자를 포함한 8~16자여야 합니다.',
          );
        }
        return '';

      case 'pwChk':
        if (!isAuthRequested) {
          return '';
        }
        if (!value) {
          return trMsg('MOBILE_000311', '새 비밀번호 확인을 입력하세요.');
        }
        if (value !== target.pw) {
          return trMsg('MOBILE_000312', '새 비밀번호가 일치하지 않습니다.');
        }
        return '';

      default:
        return '';
    }
  };

  const isContactFormatValid = authMethod === 'phone'
    ? phoneRegex.test(memberInfo.phoneNumber)
    : emailRegex.test(memberInfo.email.trim());

  const getContactPayload = () => authMethod === 'phone'
    ? { USER_CP: memberInfo.phoneNumber }
    : { EMAIL: memberInfo.email.trim() };

  const changeAuthMethod = (method: AuthMethod) => {
    if (loading || method === authMethod) return;

    setAuthMethod(method);
    setMemberInfo((prev) => ({ ...prev, phoneNumber: '', email: '', authCode: '', pw: '', pwChk: '' }));
    setIsAuthRequested(false);
    setIsAuthVerified(false);
    setAuthMessage('');
    setErrors({});
    setTouched({});
  };

  const updateMemberInfo = (key: keyof MemberInfo, value: string) => {
    let nextValue = value;

    if (key === 'phoneNumber' || key === 'authCode') {
      nextValue = value.replace(/[^0-9]/g, '');
    }

    const nextMemberInfo: MemberInfo = {
      ...memberInfo,
      [key]: nextValue,
    };

    if (nextValue === memberInfo[key]) return;

    if (key === 'phoneNumber' || key === 'email' || key === 'id' || key === 'name') {
      nextMemberInfo.authCode = '';
      nextMemberInfo.pw = '';
      nextMemberInfo.pwChk = '';

      setIsAuthRequested(false);
      setIsAuthVerified(false);
      setAuthMessage('');
    }

    setTouched((prev) => ({
      ...prev,
      [key]: true,
    }));

    setMemberInfo(nextMemberInfo);

    setErrors((prev) => {
      const nextErrors = { ...prev };

      if (touched[key]) {
        nextErrors[key] = validateField(key, nextValue, nextMemberInfo);
      } else {
        nextErrors[key] = '';
      }

      if (key === 'pw' && touched.pwChk) {
        nextErrors.pwChk = validateField(
          'pwChk',
          nextMemberInfo.pwChk,
          nextMemberInfo,
        );
      }

      return nextErrors;
    });
  };

  const handleBlurField = (key: keyof MemberInfo) => {
    setTouched((prev) => ({
      ...prev,
      [key]: true,
    }));

    setErrors((prev) => ({
      ...prev,
      [key]: validateField(key, memberInfo[key]),
    }));
  };

  const requestAuthCode = async () => {
    if (!isAuthRequestEnabled || isAuthVerified) {
      return;
    }

    setTouched((prev) => ({
      ...prev,
      [contactField]: true,
    }));
    try {
      setLoading(true);
      setAuthMessage('');
      const payload = {
        OPEN_API_YN: 'Y',
        PW_CHECK_YN: 'Y',
        USER_ID: memberInfo.id,
        USER_NAME_LOC: memberInfo.name,
        ...getContactPayload(),
        REQ_SCREEN: 'FINDPW',
      };
      const result = await Action.sendSMSForCP(payload);
      if (result.TYPE === 1) {
        Util.toastMsg(trMsg('MOBILE_000018', '인증번호가 발송되었습니다.'), 'info');
        setIsAuthRequested(true);
      }
      if (result.TYPE === -1 && result.STATUS === 200) {
        Alert.alert(
          trMsg('MOBILE_000547', '알림'),
          trMsg('MOBILE_000070', '{value1}\n관리자에게 문의하세요.', {
            value1: result.MSG,
          }),
          [{ text: trMsg('MOBILE_000549', '확인') }],
        );
      }
    } catch {
      Util.toastMsg(trMsg('MOBILE_000017', '인증번호 발송 중 오류가 발생했습니다.'), 'error');
    } finally {
      setLoading(false);
    }
    setIsAuthVerified(false);
  };

  const confirmAuthCode = async () => {
    if (loading || !isAuthRequested || memberInfo.authCode.length !== 6) return;

    try {
      setLoading(true);
      const payload = {
        OPEN_API_YN: 'Y',
        ...getContactPayload(),
        AUTH_CODE: memberInfo.authCode,
      };
      const result = await Action.checkAuthNumber(payload);
      if (result?.AUTH_YN === 'Y') {
        setIsAuthVerified(true);
        setAuthMessage('');
        Util.toastMsg(trMsg('MOBILE_000019', '인증번호가 확인되었습니다.'), 'success');
      } else {
        setIsAuthVerified(false);
        setAuthMessage(trMsg('MOBILE_000048', '인증번호를 정확하게 다시 입력해 주세요.'));
      }
    } catch {
      setIsAuthVerified(false);
      Util.toastMsg(trMsg('MOBILE_000404', '인증번호 확인 중 오류가 발생했습니다.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (loading) return;
    const nextTouched: TouchedFields = {
      id: true,
      name: true,
      [contactField]: true,
      authCode: true,
      pw: true,
      pwChk: true,
    };

    const nextErrors: ValidationErrors = {
      id: validateField('id', memberInfo.id),
      name: validateField('name', memberInfo.name),
      [contactField]: validateField(contactField, memberInfo[contactField]),
      authCode: validateField('authCode', memberInfo.authCode),
      pw: validateField('pw', memberInfo.pw),
      pwChk: validateField('pwChk', memberInfo.pwChk),
    };

    setTouched(nextTouched);
    setErrors(nextErrors);

    if (!isAuthVerified) {
      Util.toastMsg(authMethod === 'phone'
        ? trMsg('MOBILE_000154', '휴대폰 인증을 완료해주세요.')
        : trMsg('MOBILE_000663', '이메일 인증을 완료해주세요.'), 'error');
      return;
    }

    if (Object.values(nextErrors).some(Boolean)) {
      Util.toastMsg(trMsg('MOBILE_000049', '입력값을 다시 확인해주세요.'), 'error');
      return;
    }

    try {
      setLoading(true);

      const payload = {
        OPEN_API_YN: 'Y',
        USER_ID: memberInfo.id,
        USER_NAME_LOC: memberInfo.name,
        ...getContactPayload(),
        PW: memberInfo.pw,
      };

      const res = await Action.resetPassword(payload);
      if (res.TYPE === 1) {
        Util.toastMsg(trMsg('MOBILE_000296', '비밀번호가 재설정되었습니다.'), 'info');
        navigation.goBack();
      }
    } catch {
      Util.toastMsg(trMsg('MOBILE_000294', '비밀번호 재설정 중 오류가 발생했습니다.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  const getLabelMessage = (
    key: keyof MemberInfo,
  ): { text: string; type: 'error' | 'success' | '' } => {
    if (!touched[key]) {
      return { text: '', type: '' };
    }

    if (errors[key]) {
      return { text: errors[key] || '', type: 'error' };
    }

    switch (key) {
      case 'phoneNumber':
        if (isAuthVerified) {
          return { text: trMsg('MOBILE_000066', '휴대폰 인증 완료'), type: 'success' };
        }
        if (memberInfo.phoneNumber && phoneRegex.test(memberInfo.phoneNumber)) {
          return { text: trMsg('MOBILE_000067', '휴대폰 인증이 필요합니다.'), type: 'error' };
        }
        return { text: '', type: '' };

      case 'email':
        if (isAuthVerified) {
          return { text: trMsg('MOBILE_000411', '인증완료'), type: 'success' };
        }
        if (emailRegex.test(memberInfo.email.trim())) {
          return { text: trMsg('MOBILE_000664', '이메일 인증이 필요합니다.'), type: 'error' };
        }
        return { text: '', type: '' };

      case 'authCode':
        if (isAuthVerified) {
          return { text: trMsg('MOBILE_000023', '확인되었습니다.'), type: 'success' };
        }
        if (memberInfo.authCode.length === 6) {
          return { text: trMsg('MOBILE_000149', '확인 버튼을 눌러주세요.'), type: 'success' };
        }
        return { text: '', type: '' };

      case 'pw':
        if (memberInfo.pw && pwRegex.test(memberInfo.pw)) {
          return {
            text: trMsg('MOBILE_000095', '비밀번호 강도: {value1}', {
              value1: getPwStrength(memberInfo.pw),
            }),
            type: 'success',
          };
        }
        return { text: '', type: '' };

      case 'pwChk':
        if (memberInfo.pwChk && memberInfo.pw === memberInfo.pwChk) {
          return { text: trMsg('MOBILE_000313', '새 비밀번호가 일치합니다.'), type: 'success' };
        }
        return { text: '', type: '' };

      default:
        return { text: '', type: '' };
    }
  };

  const renderLabelMessage = (field: keyof MemberInfo) => {
    const message = getLabelMessage(field);

    if (!message.text) {
      return <Text style={styles.labelMessageText} />;
    }

    return (
      <Text
        style={[
          styles.labelMessageText,
          message.type === 'error'
            ? styles.labelErrorText
            : styles.labelSuccessText,
        ]}
      >
        {message.text}
      </Text>
    );
  };

  const isAuthRequestEnabled =
    !loading &&
    !!memberInfo.id.trim() &&
    !!memberInfo.name.trim() &&
    isContactFormatValid;

  const isAuthConfirmEnabled = !loading && memberInfo.authCode.length === 6;

  const isResetEnabled =
    !loading &&
    isAuthVerified &&
    !!memberInfo.pw &&
    !!memberInfo.pwChk &&
    pwRegex.test(memberInfo.pw) &&
    memberInfo.pw === memberInfo.pwChk;

  return (
    <SafeAreaView edges={['bottom']} style={styles.safeArea}>
      <View style={{ flex: 1 }}>
        <KeyboardAwareScrollView
          contentContainerStyle={{
            flexGrow: 1,
          }}
          keyboardShouldPersistTaps='handled'
          enableOnAndroid
          extraScrollHeight={180}
        >
          <View style={styles.container}>
            <View style={styles.titleBox}>
              <Text style={styles.title}>{trMsg('MOBILE_000036', '비밀번호 찾기')}</Text>
              <Text style={styles.subTitle}>
                {trMsg('MOBILE_000287', '본인 확인 후 새 비밀번호를 설정해주세요.')}
              </Text>
            </View>

            <View style={styles.sectionBox}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>{trMsg('MOBILE_000043', '아이디')}</Text>
                {renderLabelMessage('id')}
              </View>
              <TextField
                disabled={loading || isAuthRequested}
                placeholderTextColor='lightgray'
                style={styles.textFieldSt}
                autoCapitalize='none'
                onChangeValue={(value: string) => updateMemberInfo('id', value)}
                onBlur={() => handleBlurField('id')}
                value={memberInfo.id}
              />

              <View style={styles.labelRow}>
                <Text style={styles.label}>{trMsg('MOBILE_000567', '이름')}</Text>
                {renderLabelMessage('name')}
              </View>
              <TextField
                disabled={loading || isAuthRequested}
                placeholderTextColor='lightgray'
                style={styles.textFieldSt}
                autoCapitalize='none'
                onChangeValue={(value: string) =>
                  updateMemberInfo('name', value)
                }
                onBlur={() => handleBlurField('name')}
                value={memberInfo.name}
              />

              <View style={styles.labelRow}>
                <Text style={styles.label}>{trMsg('MOBILE_000660', '본인 인증')}</Text>
                {renderLabelMessage(contactField)}
              </View>
              <View style={styles.authMethodRow}>
                <LVRadioButton
                  title={trMsg('MOBILE_000064', '휴대폰 번호')}
                  gubun={authMethod === 'phone'}
                  onPress={() => changeAuthMethod('phone')}
                />
                <LVRadioButton
                  title={trMsg('MOBILE_000661', '이메일')}
                  gubun={authMethod === 'email'}
                  onPress={() => changeAuthMethod('email')}
                />
              </View>
              <View style={[LVStyles.row, styles.inlineRow]}>
                <TextField
                  key={authMethod}
                  accessibilityLabel={authMethod === 'phone'
                    ? trMsg('MOBILE_000064', '휴대폰 번호')
                    : trMsg('MOBILE_000661', '이메일')}
                  disabled={loading || isAuthRequested}
                  keyboardType={authMethod === 'phone' ? 'numeric' : 'email-address'}
                  placeholder={authMethod === 'phone' ? 'ex. 01012345678' : 'ex. name@example.com'}
                  maxLength={authMethod === 'phone' ? 11 : 254}
                  placeholderTextColor='lightgray'
                  style={[styles.textFieldSt, styles.inlineInput]}
                  autoCapitalize='none'
                  autoCorrect={false}
                  onChangeValue={(value: string) => updateMemberInfo(contactField, value)}
                  onBlur={() => handleBlurField(contactField)}
                  value={memberInfo[contactField]}
                />
                <LVButton
                  title={
                    isAuthRequested
                      ? trMsg('MOBILE_000572', '재전송')
                      : trMsg('MOBILE_000020', '인증요청')
                  }
                  disabled={!isAuthRequestEnabled || isAuthVerified}
                  onPress={requestAuthCode}
                  buttonStyle={[
                    styles.button,
                    (!isAuthRequestEnabled || isAuthVerified) &&
                      styles.buttonDisabled,
                  ]}
                  textStyle={{
                    color:
                      !isAuthRequestEnabled || isAuthVerified
                        ? '#AEB6BF'
                        : '#27A7FF',
                  }}
                />
              </View>

              {isAuthRequested && !isAuthVerified && (
                <>
                  <View style={styles.labelRow}>
                    <Text style={styles.label}>{trMsg('MOBILE_000586', '인증번호')}</Text>
                    {renderLabelMessage('authCode')}
                  </View>

                  <View style={styles.authBox}>
                    <View style={[LVStyles.row, styles.inlineRow]}>
                      <TextField
                        keyboardType='numeric'
                        placeholder={trMsg('MOBILE_000016', '인증번호 6자리 입력')}
                        maxLength={6}
                        placeholderTextColor='lightgray'
                        style={[styles.textFieldSt, styles.inlineInput]}
                        autoCapitalize='none'
                        onChangeValue={(value: string) => {
                          updateMemberInfo('authCode', value);
                          setAuthMessage('');
                        }}
                        onBlur={() => handleBlurField('authCode')}
                        value={memberInfo.authCode}
                      />
                      <LVButton
                        title={trMsg('MOBILE_000549', '확인')}
                        disabled={!isAuthConfirmEnabled}
                        onPress={
                          isAuthConfirmEnabled
                            ? confirmAuthCode
                            : undefined
                        }
                        buttonStyle={[
                          styles.button,
                          !isAuthConfirmEnabled &&
                            styles.buttonDisabled,
                        ]}
                        textStyle={{
                          color:
                            isAuthConfirmEnabled
                              ? '#27A7FF'
                              : '#AEB6BF',
                        }}
                      />
                    </View>

                    <View style={styles.authInfoRow}>
                      <Text style={[styles.labelErrorText]}>
                        {authMessage}
                      </Text>
                    </View>
                  </View>
                </>
              )}
            </View>

            {isAuthVerified && (
              <View style={styles.sectionBox}>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>{trMsg('MOBILE_000100', '새 비밀번호')}</Text>
                  {renderLabelMessage('pw')}
                </View>
                <TextField
                  placeholder={trMsg('MOBILE_000003', '대소문자, 특수문자, 숫자 포함하여 8~16자')}
                  maxLength={16}
                  placeholderTextColor='lightgray'
                  style={styles.textFieldSt}
                  autoCapitalize='none'
                  onChangeValue={(value: string) =>
                    updateMemberInfo('pw', value)
                  }
                  onBlur={() => handleBlurField('pw')}
                  value={memberInfo.pw}
                  secureTextEntry={!visiblePwd}
                />

                <View style={styles.labelRow}>
                  <Text style={styles.label}>{trMsg('MOBILE_000101', '새 비밀번호 확인')}</Text>
                  {renderLabelMessage('pwChk')}
                </View>
                <TextField
                  placeholder={trMsg('MOBILE_000314', '새 비밀번호를 다시 입력하세요')}
                  maxLength={16}
                  placeholderTextColor='lightgray'
                  style={styles.textFieldSt}
                  autoCapitalize='none'
                  onChangeValue={(value: string) =>
                    updateMemberInfo('pwChk', value)
                  }
                  onBlur={() => handleBlurField('pwChk')}
                  value={memberInfo.pwChk}
                  secureTextEntry={!visiblePwd}
                />

                <Text style={styles.guideText}>
                  {trMsg(
                    'MOBILE_000297',
                    '비밀번호는 대문자, 소문자, 숫자, 특수문자를 포함한 8~16자로 입력해주세요.',
                  )}
                </Text>
              </View>
            )}
          </View>
        </KeyboardAwareScrollView>

        <View style={[LVStyles.bottomButtonView]}>
          <LVButton
            title={trMsg('MOBILE_000293', '비밀번호 재설정')}
            disabled={!isResetEnabled}
            onPress={handleResetPassword}
            buttonStyle={styles.submitButton}
          />
        </View>
      </View>
      {loading && <LVLoadingIndicator />}
    </SafeAreaView>
  );
};
export default SGN030101;

const styles = StyleSheet.create({
  button: {
    backgroundColor: '#FFF',
    borderColor: '#27A7FF',
    borderWidth: 1,
    padding: 10,
  },
  buttonDisabled: {
    backgroundColor: '#F3F5F7',
    borderColor: '#D5DADF',
  },
  safeArea: {
    flex: 1,
    justifyContent: 'space-between',
    backgroundColor: '#FFF',
  },
  container: {
    marginVertical: 10,
    marginHorizontal: 20,
    padding: 5,
    paddingBottom: 120,
  },
  titleBox: {
    marginTop: 12,
    marginBottom: 24,
    paddingHorizontal: 8,
  },
  title: {
    color: '#373747',
    fontSize: 24,
    fontWeight: '800',
    marginBottom: 8,
  },
  subTitle: {
    color: '#6B7280',
    fontSize: 14,
    lineHeight: 20,
  },
  sectionBox: {
    marginBottom: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: '#EEF1F4',
    borderRadius: 12,
    backgroundColor: '#FFF',
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 24,
    marginBottom: 4,
  },
  label: {
    color: '#373747',
    fontSize: 16,
    flexShrink: 1,
  },
  labelMessageText: {
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'right',
    marginLeft: 12,
  },
  labelErrorText: {
    color: '#FF9294',
  },
  labelSuccessText: {
    color: '#27A7FF',
  },
  textFieldSt: {
    width: '100%',
    marginBottom: 10,
    backgroundColor: 'transparent',
    borderColor: 'lightgray',
    borderRadius: 8,
  },
  authMethodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    rowGap: 8,
    marginBottom: 10,
  },
  inlineRow: {
    marginBottom: 10,
  },
  inlineInput: {
    marginBottom: 0,
    flex: 1,
    marginRight: 8,
  },
  authBox: {
    marginTop: 2,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E5E8EC',
    borderRadius: 10,
    backgroundColor: '#FAFBFC',
  },
  authInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  guideText: {
    fontSize: 12,
    color: '#6B7280',
    lineHeight: 18,
    marginTop: 4,
  },
  submitButton: {
    flex: 1,
  },
});
