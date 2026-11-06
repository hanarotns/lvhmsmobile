import { trMsg, useLanguageVersion } from '@/src/i18n';
import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { useEmpStore } from '@/src/stores/empStore';
import { useLoginStore } from '@/src/stores/loginStore';
import { useSessionStore } from '@/src/stores/sessionStore';

import {
  LVButton,
  LVLoadingIndicator,
  LVStyles,
  Text,
  TextField,
} from '@/src/components';
import { Util } from '@/src/lib';
import { useIsFocused } from '@react-navigation/native';
import * as MYHAction from '../MyHome/Action'; // API통신 (파일첨부)

type MemberInfo = {
  phoneNumber: string;
  authCode: string;
};

type ValidationErrors = Partial<Record<keyof MemberInfo, string>>;
type TouchedFields = Partial<Record<keyof MemberInfo, boolean>>;

const phoneRegex = /^01[0-9]\d{7,8}$/;

const AuthScreen = (props) => {
  useLanguageVersion();
  const { setUserCp, isPassCompany = false } = props;

  const isFocused = useIsFocused();
  const loginInfo = useLoginStore((state) => state.loginInfo);
  const setLoginInfo = useLoginStore((state) => state.setLoginInfo);
  const sessionInfo = useSessionStore((state) => state.sessionInfo);
  const setSessionInfo = useSessionStore((state) => state.setSessionInfo);
  const empInfo = useEmpStore((state) => state.empInfo);
  const setEmpInfo = useEmpStore((state) => state.setEmpInfo);

  const [loading, setLoading] = useState(true);

  const [memberInfo, setMemberInfo] = useState<MemberInfo>({
    phoneNumber: '',
    authCode: '',
  });
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [touched, setTouched] = useState<TouchedFields>({});
  const [isPhoneAuthRequested, setIsPhoneAuthRequested] = useState(false);
  const [isPhoneAuthVerified, setIsPhoneAuthVerified] = useState(false);
  const [phoneAuthMessage, setPhoneAuthMessage] = useState('');

  useEffect(() => {
    if (isFocused) {
      mount();
    }
  }, [isFocused]);

  const mount = async () => {
    setLoading(false);
  };

  const validateField = (
    key: keyof MemberInfo,
    value: string,
    nextMemberInfo?: MemberInfo,
  ) => {
    const target = nextMemberInfo ?? memberInfo;

    switch (key) {
      case 'phoneNumber':
        if (!value) {
          return trMsg('MOBILE_000024', '휴대폰 번호를 입력하세요.');
        }
        if (!phoneRegex.test(value)) {
          return trMsg('MOBILE_000065', '휴대폰 번호 형식이 올바르지 않습니다.');
        }
        return '';

      case 'authCode':
        if (!isPhoneAuthRequested) {
          return '';
        }
        if (!value) {
          return trMsg('MOBILE_000126', '인증번호를 입력하세요.');
        }
        if (value.length !== 6) {
          return trMsg('MOBILE_000125', '인증번호 6자리를 입력하세요.');
        }
        return '';

      default:
        return '';
    }
  };

  const isPhoneFormatValid = phoneRegex.test(memberInfo.phoneNumber);

  useEffect(() => {
    setUserCp(
      isPhoneFormatValid && (isPassCompany || isPhoneAuthVerified)
        ? memberInfo.phoneNumber
        : '',
    );
  }, [isPassCompany, isPhoneFormatValid, isPhoneAuthVerified, memberInfo.phoneNumber, setUserCp]);

  const updateMemberInfo = (key: keyof MemberInfo, value: string) => {
    let nextValue = value;

    if (key === 'phoneNumber' || key === 'authCode') {
      nextValue = value.replace(/[^0-9]/g, '');
    }

    const nextMemberInfo: MemberInfo = {
      ...memberInfo,
      [key]: nextValue,
    };

    if (key === 'phoneNumber') {
      nextMemberInfo.authCode = '';
      setIsPhoneAuthRequested(false);
      setIsPhoneAuthVerified(false);
      setPhoneAuthMessage('');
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

  // 휴대폰 인증 레이아웃용 핸들러
  const requestPhoneAuthCode = async () => {
    if (isPassCompany || !isPhoneFormatValid) {
      return;
    }

    setTouched((prev) => ({
      ...prev,
      phoneNumber: true,
    }));
    try {
      const payload = {
        USER_CP: memberInfo?.phoneNumber,
        REQ_SCREEN: 'MYPAGE',
      };
      const result = await MYHAction.sendSMSForCP(payload);
      if (result.TYPE === 1) {
        Util.toastMsg(trMsg('MOBILE_000018', '인증번호가 발송되었습니다.'), 'info');
        setIsPhoneAuthRequested(true);
      }
      if (result.TYPE === -1 && result.STATUS === 200) {
        Alert.alert(trMsg('MOBILE_000547', '알림'), trMsg('MOBILE_000070', '{value1}\n관리자에게 문의하세요.', { value1: result.MSG }), [{ text: trMsg('MOBILE_000549', '확인') }]);
      }
    } catch (error) {
      Util.toastMsg(trMsg('MOBILE_000017', '인증번호 발송 중 오류가 발생했습니다.'), 'error');
    }
    setIsPhoneAuthVerified(false);
  };

  const confirmPhoneAuthCode = async () => {
    if (isPassCompany) return;
    const payload = {
      USER_CP: memberInfo?.phoneNumber,
      AUTH_CODE: memberInfo.authCode,
    };
    const result = await MYHAction.checkAuthNumber(payload);
    if (result?.AUTH_YN === 'Y') {
      setIsPhoneAuthVerified(true);
      Util.toastMsg(trMsg('MOBILE_000019', '인증번호가 확인되었습니다.'), 'success');
    } else {
      setIsPhoneAuthVerified(false);
      setPhoneAuthMessage(trMsg('MOBILE_000048', '인증번호를 정확하게 다시 입력해 주세요.'));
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
        if (isPassCompany) {
          return { text: '', type: '' };
        }
        if (isPhoneAuthVerified) {
          return { text: trMsg('MOBILE_000066', '휴대폰 인증 완료'), type: 'success' };
        }
        if (memberInfo.phoneNumber && phoneRegex.test(memberInfo.phoneNumber)) {
          return { text: trMsg('MOBILE_000067', '휴대폰 인증이 필요합니다.'), type: 'error' };
        }
        return { text: '', type: '' };

      case 'authCode':
        if (isPhoneAuthVerified) {
          return { text: trMsg('MOBILE_000023', '확인되었습니다.'), type: 'success' };
        }
        if (memberInfo.authCode.length === 6) {
          return { text: trMsg('MOBILE_000149', '확인 버튼을 눌러주세요.'), type: 'success' };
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

  return (
    <View>
      <View style={{ flex: 1 }}>
        <Text style={styles.subTitle}>
          {isPassCompany
            ? trMsg('MOBILE_000024', '휴대폰 번호를 입력하세요.')
            : trMsg('MOBILE_000497', '휴대폰번호 변경을 위한 인증절차가 필요합니다.')}
        </Text>
        <View style={styles.container}>
          <View style={styles.sectionBox}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>{trMsg('MOBILE_000064', '휴대폰 번호')}</Text>
              {renderLabelMessage('phoneNumber')}
            </View>
            <View style={[LVStyles.row, styles.inlineRow]}>
              <TextField
                disabled={!isPassCompany && isPhoneAuthRequested}
                keyboardType='numeric'
                placeholder='ex. 01012345678'
                maxLength={11}
                placeholderTextColor='lightgray'
                style={[styles.textFieldSt, styles.inlineInput]}
                autoCapitalize='none'
                onChangeValue={(value: string) =>
                  updateMemberInfo('phoneNumber', value)
                }
                onBlur={() => handleBlurField('phoneNumber')}
                value={memberInfo.phoneNumber}
              />
              {!isPassCompany && <LVButton
                title={isPhoneAuthRequested ? trMsg('MOBILE_000572', '재전송') : trMsg('MOBILE_000020', '인증요청')}
                disabled={!isPhoneFormatValid || isPhoneAuthVerified}
                onPress={requestPhoneAuthCode}
                buttonStyle={[
                  styles.button,
                  (!isPhoneFormatValid || isPhoneAuthVerified) &&
                    styles.buttonDisabled,
                ]}
                textStyle={{
                  color:
                    !isPhoneFormatValid || isPhoneAuthVerified
                      ? '#AEB6BF'
                      : '#27A7FF',
                }}
              />}
            </View>

            {!isPassCompany && isPhoneAuthRequested && !isPhoneAuthVerified && (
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
                        setPhoneAuthMessage('');
                      }}
                      onBlur={() => handleBlurField('authCode')}
                      value={memberInfo.authCode}
                    />
                    <LVButton
                      title={trMsg('MOBILE_000549', '확인')}
                      onPress={
                        memberInfo.authCode.length === 6
                          ? confirmPhoneAuthCode
                          : undefined
                      }
                      buttonStyle={[
                        styles.button,
                        memberInfo.authCode.length !== 6 &&
                          styles.buttonDisabled,
                      ]}
                      textStyle={{
                        color:
                          memberInfo.authCode.length === 6
                            ? '#27A7FF'
                            : '#AEB6BF',
                      }}
                    />
                  </View>

                  <View style={styles.authInfoRow}>
                    <Text style={[styles.labelErrorText]}>
                      {phoneAuthMessage}
                    </Text>
                  </View>
                </View>
              </>
            )}
          </View>
        </View>
      </View>
      {loading && <LVLoadingIndicator />}
    </View>
  );
};
export default AuthScreen;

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
    padding: 5,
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
  sectionBox: {},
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
  authInfoText: {
    flex: 1,
    fontSize: 12,
    color: '#6B7280',
    marginRight: 8,
  },
  authSuccessText: {
    color: '#27A7FF',
    fontWeight: '600',
  },
  authTimerText: {
    fontSize: 12,
    color: '#27A7FF',
    fontWeight: '600',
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
