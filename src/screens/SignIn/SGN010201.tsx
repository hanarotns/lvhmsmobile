import { useSignInLanguage } from '@/src/i18n/signInLanguage';
import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import {
  KeyboardAwareScrollView,
  LVButton,
  LVLoadingIndicator,
  LVRadioButton,
  LVSelectBox,
  LVStyles,
  SafeAreaView,
  Text,
  TextField,
} from '@/src/components';
import { Util } from '@/src/lib';
import { useNavigation } from '@react-navigation/native';
import * as Action from './Action';

type MemberInfo = {
  companyCode: string;
  vendorCode: string;
  vendorName: string;
  pw: string;
  pwChk: string;
  name: string;
  birthday: string;
  gender: 'M' | 'F' | '';
  phoneNumber: string;
  email: string;
};

type ValidationErrors = Partial<Record<keyof MemberInfo, string>>;
type TouchedFields = Partial<Record<keyof MemberInfo, boolean>>;
type LabelMessage = {
  text: string;
  type: 'error' | 'success' | '';
};

const birthdayRegex = /^\d{8}$/;
const phoneRegex = /^01[0-9]\d{7,8}$/;
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const pwRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,16}$/;

const initialMemberInfo: MemberInfo = {
  companyCode: '',
  vendorCode: '',
  vendorName: '',
  pw: '',
  pwChk: '',
  name: '',
  birthday: '',
  gender: '',
  phoneNumber: '',
  email: '',
};

const SGN010201 = () => {
  const { trMsg } = useSignInLanguage();
  const FIELD_LIST: {
    checkId: keyof MemberInfo;
    label: string;
    required?: boolean;
  }[] = [
    { checkId: 'companyCode', label: trMsg('MOBILE_000577', '법인'), required: true },
    { checkId: 'vendorCode', label: trMsg('MOBILE_000332', '소속업체') },
    { checkId: 'phoneNumber', label: trMsg('MOBILE_000494', '휴대폰 번호(아이디)'), required: true },
    { checkId: 'pw', label: trMsg('MOBILE_000094', '비밀번호'), required: true },
    { checkId: 'pwChk', label: trMsg('MOBILE_000295', '비밀번호 확인'), required: true },
    { checkId: 'name', label: trMsg('MOBILE_000567', '이름'), required: true },
    { checkId: 'birthday', label: trMsg('MOBILE_000579', '생년월일'), required: true },
    { checkId: 'gender', label: trMsg('MOBILE_000581', '성별'), required: true },
    { checkId: 'email', label: trMsg('MOBILE_000190', '개인 이메일') },
  ];

  const movingScreen = useNavigation();
  const [loading, setLoading] = useState(false);
  const [memberInfo, setMemberInfo] = useState<MemberInfo>(initialMemberInfo);
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [touched, setTouched] = useState<TouchedFields>({});
  const [isPhoneAuthRequested, setIsPhoneAuthRequested] = useState(false);
  const [isPhoneAuthVerified, setIsPhoneAuthVerified] = useState(false);
  const [phoneAuthCode, setPhoneAuthCode] = useState('');
  const [phoneAuthMessage, setPhoneAuthMessage] = useState('');
  const [companyList, setCompanyList] = useState([]);
  const [vendorList, setVendorList] = useState([]);

  useEffect(() => {
    mount();
  }, []);

  useEffect(() => {
    setVendorList([]);

    if (!memberInfo.companyCode) {
      return;
    }

    let isActive = true;

    const getVendorList = async () => {
      const vendorRes = await Action.getVendorList({
        OPEN_API_YN: 'Y',
        GCODE: 'TEMP_AGENCY',
        S_COMPANY_CODE: memberInfo.companyCode,
      });
      if (isActive) {
        setVendorList(vendorRes);
      }
    };

    getVendorList();

    return () => {
      isActive = false;
    };
  }, [memberInfo.companyCode]);

  const mount = async () => {
    setLoading(true);

    const companyRes = await Action.getCompanyList({
      OPEN_API_YN: 'Y',
      GCODE: 'DAY_USE_COMPANY_CODE',
    });
    setCompanyList(companyRes);

    setLoading(false);
  };

  const isValidBirthday = (value: string) => {
    if (!birthdayRegex.test(value)) {
      return false;
    }

    const yyyy = Number(value.slice(0, 4));
    const mm = Number(value.slice(4, 6));
    const dd = Number(value.slice(6, 8));

    if (mm < 1 || mm > 12) {
      return false;
    }

    const lastDay = new Date(yyyy, mm, 0).getDate();

    return dd >= 1 && dd <= lastDay;
  };

  const validateField = (
    key: keyof MemberInfo,
    value: string,
    nextMemberInfo?: MemberInfo,
  ) => {
    const target = nextMemberInfo ?? memberInfo;

    switch (key) {
      case 'companyCode':
        if (!value) return trMsg('MOBILE_000092', '법인을 선택하세요.');
        return '';

      case 'vendorCode':
        return '';

      case 'pw':
        if (!value) return trMsg('MOBILE_000098', '비밀번호를 입력하세요.');
        if (!pwRegex.test(value)) {
          return trMsg(
            'MOBILE_000031',
            '대/소문자, 숫자, 특수문자를 포함한 8~16자여야 합니다.',
          );
        }
        return '';

      case 'pwChk':
        if (!value) return trMsg('MOBILE_000096', '비밀번호 확인을 입력하세요.');
        if (value !== target.pw) return trMsg('MOBILE_000037', '비밀번호가 일치하지 않습니다.');
        return '';

      case 'name':
        if (!value.trim()) return trMsg('MOBILE_000121', '이름을 입력하세요.');
        return '';

      case 'birthday':
        if (!value) return trMsg('MOBILE_000317', '생년월일을 입력하세요.');
        if (!birthdayRegex.test(value)) return trMsg('MOBILE_000316', '생년월일 8자리를 입력하세요.');
        if (!isValidBirthday(value)) return trMsg('MOBILE_000377', '올바른 생년월일이 아닙니다.');
        return '';

      case 'gender':
        if (!value) return trMsg('MOBILE_000326', '성별을 선택하세요.');
        return '';

      case 'phoneNumber':
        if (!value) return trMsg('MOBILE_000024', '휴대폰 번호를 입력하세요.');
        if (!phoneRegex.test(value)) {
          return trMsg('MOBILE_000065', '휴대폰 번호 형식이 올바르지 않습니다.');
        }
        if (!isPhoneAuthVerified) {
          return trMsg('MOBILE_000154', '휴대폰 인증을 완료해주세요.');
        }
        return '';

      case 'email':
        // 입력하지 않은 경우 허용
        if (!value) return '';

        // 입력한 경우에만 이메일 형식 검사
        if (!emailRegex.test(value)) {
          return trMsg('MOBILE_000397', '이메일 형식이 올바르지 않습니다.');
        }
        return '';

      default:
        return '';
    }
  };

  const isPhoneFormatValid = phoneRegex.test(memberInfo.phoneNumber);

  const updateMemberInfo = (key: keyof MemberInfo, value: string) => {
    if (
      (key === 'vendorCode' || key === 'vendorName') &&
      !memberInfo.companyCode
    ) {
      return;
    }

    let nextValue = value;

    if (key === 'birthday' || key === 'phoneNumber') {
      nextValue = value.replace(/[^0-9]/g, '');
    }

    const nextMemberInfo: MemberInfo = {
      ...memberInfo,
      [key]: nextValue,
    };

    if (key === 'phoneNumber') {
      setIsPhoneAuthRequested(false);
      setPhoneAuthCode('');
      setPhoneAuthMessage('');
      setIsPhoneAuthVerified(false);
    }

    setTouched((prev) => ({
      ...prev,
      [key]: true,
    }));

    setMemberInfo((prev) => {
      const nextInfo: MemberInfo = {
        ...prev,
        [key]: nextValue,
      };

      if (key === 'companyCode' && nextValue !== prev.companyCode) {
        nextInfo.vendorCode = '';
        nextInfo.vendorName = '';
      }

      return nextInfo;
    });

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

  const getLabelMessage = (key: keyof MemberInfo): LabelMessage => {
    if (!touched[key]) {
      return { text: '', type: '' };
    }

    if (errors[key]) {
      return { text: errors[key] || '', type: 'error' };
    }

    switch (key) {
      case 'companyCode':
        if (memberInfo.companyCode) {
          return { text: trMsg('MOBILE_000038', '선택되었습니다.'), type: 'success' };
        }
        return { text: '', type: '' };

      case 'vendorCode':
        if (memberInfo.vendorCode) {
          return { text: trMsg('MOBILE_000038', '선택되었습니다.'), type: 'success' };
        }
        return { text: '', type: '' };

      case 'pw':
        if (memberInfo.pw && pwRegex.test(memberInfo.pw)) {
          return { text: trMsg('MOBILE_000301', '사용 가능한 비밀번호입니다.'), type: 'success' };
        }
        return { text: '', type: '' };

      case 'pwChk':
        if (memberInfo.pwChk && memberInfo.pw === memberInfo.pwChk) {
          return { text: trMsg('MOBILE_000097', '비밀번호가 일치합니다.'), type: 'success' };
        }
        return { text: '', type: '' };

      case 'birthday':
        if (memberInfo.birthday && isValidBirthday(memberInfo.birthday)) {
          return { text: trMsg('MOBILE_000023', '확인되었습니다.'), type: 'success' };
        }
        return { text: '', type: '' };

      case 'gender':
        if (memberInfo.gender) {
          return { text: trMsg('MOBILE_000038', '선택되었습니다.'), type: 'success' };
        }
        return { text: '', type: '' };

      case 'phoneNumber':
        if (isPhoneAuthVerified) {
          return { text: trMsg('MOBILE_000066', '휴대폰 인증 완료'), type: 'success' };
        }
        if (memberInfo.phoneNumber && phoneRegex.test(memberInfo.phoneNumber)) {
          return { text: trMsg('MOBILE_000067', '휴대폰 인증이 필요합니다.'), type: 'error' };
        }
        return { text: '', type: '' };

      case 'email':
        if (memberInfo.email && emailRegex.test(memberInfo.email)) {
          return { text: trMsg('MOBILE_000023', '확인되었습니다.'), type: 'success' };
        }
        return { text: '', type: '' };

      default:
        return { text: '', type: '' };
    }
  };

  const validateForm = () => {
    const nextTouched: TouchedFields = {
      companyCode: true,
      vendorCode: true,
      pw: true,
      pwChk: true,
      name: true,
      birthday: true,
      gender: true,
      phoneNumber: true,
      email: true,
    };

    const nextErrors: ValidationErrors = {
      companyCode: validateField('companyCode', memberInfo.companyCode),
      vendorCode: validateField('vendorCode', memberInfo.vendorCode),
      pw: validateField('pw', memberInfo.pw),
      pwChk: validateField('pwChk', memberInfo.pwChk),
      name: validateField('name', memberInfo.name),
      birthday: validateField('birthday', memberInfo.birthday),
      gender: validateField('gender', memberInfo.gender),
      phoneNumber: validateField('phoneNumber', memberInfo.phoneNumber),
      email: validateField('email', memberInfo.email),
    };

    setTouched(nextTouched);
    setErrors(nextErrors);

    return !Object.values(nextErrors).some(Boolean);
  };

  const requestPhoneAuthCode = async () => {
    if (!isPhoneFormatValid) {
      return;
    }

    setTouched((prev) => ({
      ...prev,
      phoneNumber: true,
    }));
    try {
      setLoading(true);

      const duplicateResult = await Action.checkDuplicateId({
        OPEN_API_YN: 'Y',
        USER_ID: memberInfo.phoneNumber,
      });

      if (duplicateResult?.CNT !== 0) {
        setIsPhoneAuthRequested(false);
        setIsPhoneAuthVerified(false);
        setErrors((prev) => ({
          ...prev,
          phoneNumber: trMsg('MOBILE_000537', '이미 사용중인 휴대폰 번호입니다.'),
        }));
        Alert.alert(
          trMsg('MOBILE_000547', '알림'),
          trMsg(
            'MOBILE_000398',
            '이미 사용중인 휴대폰 번호입니다.\n관리자에게 문의하세요.',
          ),
          [{ text: trMsg('MOBILE_000549', '확인') }],
        );
        return;
      }

      const payload = {
        OPEN_API_YN: 'Y',
        USER_CP: memberInfo.phoneNumber,
        REQ_SCREEN: 'SIGNUP',
      };
      const result = await Action.sendSMSForCP(payload);

      if (result.TYPE === 1) {
        setPhoneAuthCode('');
        setPhoneAuthMessage('');
        setIsPhoneAuthRequested(true);
        setIsPhoneAuthVerified(false);
        Util.toastMsg(trMsg('MOBILE_000018', '인증번호가 발송되었습니다.'), 'info');
      } else {
        Util.toastMsg(
          result?.MSG || trMsg('MOBILE_000407', '인증번호를 발송하지 못했습니다.'),
          'error',
        );
      }
    } catch (error) {
      Util.toastMsg(trMsg('MOBILE_000017', '인증번호 발송 중 오류가 발생했습니다.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  const confirmPhoneAuthCode = async () => {
    if (phoneAuthCode.length !== 6) {
      return;
    }

    try {
      setLoading(true);

      const payload = {
        OPEN_API_YN: 'Y',
        USER_CP: memberInfo.phoneNumber,
        AUTH_CODE: phoneAuthCode,
      };
      const result = await Action.checkAuthNumber(payload);

      if (result?.AUTH_YN === 'Y') {
        setIsPhoneAuthVerified(true);
        setPhoneAuthMessage('');
        setErrors((prev) => ({ ...prev, phoneNumber: '' }));
        Util.toastMsg(trMsg('MOBILE_000019', '인증번호가 확인되었습니다.'), 'success');
        return;
      }

      setIsPhoneAuthVerified(false);
      setPhoneAuthMessage(trMsg('MOBILE_000048', '인증번호를 정확하게 다시 입력해 주세요.'));
    } catch (error) {
      setIsPhoneAuthVerified(false);
      Util.toastMsg(trMsg('MOBILE_000404', '인증번호 확인 중 오류가 발생했습니다.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    const isValid = validateForm();

    if (!isValid) {
      Util.toastMsg(trMsg('MOBILE_000049', '입력값을 다시 확인해주세요.'), 'error');
      return;
    }

    try {
      setLoading(true);

      const payload = {
        OPEN_API_YN: 'Y',
        COMPANY_CODE: memberInfo.companyCode,
        VENDOR_CODE: memberInfo.vendorCode,
        VENDOR_NAME: memberInfo.vendorName,
        USER_ID: memberInfo.phoneNumber,
        PW: memberInfo.pw,
        USER_NAME: memberInfo.name,
        BIRTHDAY: memberInfo.birthday,
        GENDER: memberInfo.gender,
        USER_CP: memberInfo.phoneNumber,
        EMAIL: memberInfo.email,
      };

      const result = await Action.applyOfSignUp(payload);
      if (result.TYPE === 1) {
        Alert.alert(
          trMsg('MOBILE_000547', '알림'),
          trMsg(
            'MOBILE_000489',
            '회원가입 신청이 완료되었습니다.\n관리자 승인 후 로그인 가능합니다.',
          ),
          [{ text: trMsg('MOBILE_000549', '확인') }],
        );
        movingScreen.goBack();
        movingScreen.goBack();
      } else {
        Util.toastMsg(
          result?.MSG || trMsg('MOBILE_000488', '회원가입 신청에 실패했습니다.'),
          'error',
        );
      }
    } catch (error) {
      Util.toastMsg(trMsg('MOBILE_000487', '회원가입 신청 중 오류가 발생했습니다.'), 'error');
    } finally {
      setLoading(false);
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

  const renderPhoneVerificationSection = () => {
    return (
      <View style={styles.phoneAuthWrapper}>
        <View style={[LVStyles.row, styles.phoneAuthRow]}>
          <TextField
            keyboardType='numeric'
            placeholder={trMsg('MOBILE_000016', '인증번호 6자리 입력')}
            maxLength={6}
            placeholderTextColor='lightgray'
            style={[
              styles.textFieldSt,
              { marginBottom: 0, flex: 1, marginRight: 8 },
            ]}
            autoCapitalize='none'
            onChangeValue={(value: string) => {
              setPhoneAuthCode(value.replace(/[^0-9]/g, ''));
              setPhoneAuthMessage('');
            }}
            value={phoneAuthCode}
          />
          <LVButton
            title={trMsg('MOBILE_000549', '확인')}
            disabled={phoneAuthCode.length !== 6}
            onPress={confirmPhoneAuthCode}
            buttonStyle={[
              styles.button,
              phoneAuthCode.length !== 6 && styles.buttonDisabled,
            ]}
            textStyle={{
              color: phoneAuthCode.length === 6 ? '#27A7FF' : '#AEB6BF',
            }}
          />
        </View>

        <View style={styles.phoneAuthInfoBox}>
          <Text style={styles.phoneAuthInfoText}>
            {phoneAuthMessage ||
              trMsg('MOBILE_000409', '인증번호를 입력하고 확인 버튼을 눌러주세요.')}
          </Text>
        </View>
      </View>
    );
  };

  const renderTextField = (field: keyof MemberInfo) => {
    switch (field) {
      case 'companyCode':
        return (
          <LVSelectBox
            data={companyList}
            value={memberInfo.companyCode}
            displayField='COMPANY_NAME'
            valueField='COMPANY_CODE'
            placeholder={trMsg('MOBILE_000092', '법인을 선택하세요.')}
            onChange={(value: string) => updateMemberInfo('companyCode', value)}
            onBlur={() => handleBlurField('companyCode')}
            style={styles.textFieldSt}
          />
        );

      case 'vendorCode':
        return (
          <LVSelectBox
            key={memberInfo.companyCode}
            data={vendorList}
            value={memberInfo.vendorCode}
            displayField='VENDOR_NAME'
            valueField='VENDOR_CODE'
            disabled={!memberInfo.companyCode}
            placeholder={
              memberInfo.companyCode
                ? trMsg('MOBILE_000333', '소속업체를 선택하세요.')
                : trMsg('MOBILE_000274', '법인을 먼저 선택하세요.')
            }
            onChange={(value: string, display: string) => {
              updateMemberInfo('vendorCode', value);
              updateMemberInfo('vendorName', display);
            }}
            onBlur={() => handleBlurField('vendorCode')}
            style={styles.textFieldSt}
          />
        );

      case 'pw':
        return (
          <TextField
            placeholder={trMsg('MOBILE_000003', '대소문자, 특수문자, 숫자 포함하여 8~16자')}
            maxLength={16}
            placeholderTextColor='lightgray'
            style={styles.textFieldSt}
            autoCapitalize='none'
            onChangeValue={(value: string) => updateMemberInfo('pw', value)}
            onBlur={() => handleBlurField('pw')}
            value={memberInfo.pw}
            secureTextEntry
          />
        );

      case 'pwChk':
        return (
          <TextField
            placeholder={trMsg('MOBILE_000003', '대소문자, 특수문자, 숫자 포함하여 8~16자')}
            maxLength={16}
            placeholderTextColor='lightgray'
            style={styles.textFieldSt}
            autoCapitalize='none'
            onChangeValue={(value: string) => updateMemberInfo('pwChk', value)}
            onBlur={() => handleBlurField('pwChk')}
            value={memberInfo.pwChk}
            secureTextEntry
          />
        );

      case 'name':
        return (
          <TextField
            placeholderTextColor='#141414'
            maxLength={20}
            style={styles.textFieldSt}
            autoCapitalize='none'
            onChangeValue={(value: string) => updateMemberInfo('name', value)}
            onBlur={() => handleBlurField('name')}
            value={memberInfo.name}
          />
        );

      case 'birthday':
        return (
          <TextField
            keyboardType='numeric'
            placeholder='ex. 19900101'
            placeholderTextColor='lightgray'
            style={styles.textFieldSt}
            autoCapitalize='none'
            maxLength={8}
            onChangeValue={(value: string) =>
              updateMemberInfo('birthday', value)
            }
            onBlur={() => handleBlurField('birthday')}
            value={memberInfo.birthday}
          />
        );

      case 'gender':
        return (
          <View style={[LVStyles.row, styles.genderRow]}>
            <LVRadioButton
              title={trMsg('MOBILE_000234', '남성')}
              gubun={memberInfo.gender === 'M'}
              onPress={() => updateMemberInfo('gender', 'M')}
            />
            <LVRadioButton
              title={trMsg('MOBILE_000358', '여성')}
              gubun={memberInfo.gender === 'F'}
              onPress={() => updateMemberInfo('gender', 'F')}
            />
          </View>
        );

      case 'phoneNumber':
        return (
          <>
            <View style={[LVStyles.row, { marginBottom: 10 }]}>
              <TextField
                keyboardType='numeric'
                placeholder='ex. 01012345678'
                maxLength={11}
                placeholderTextColor='lightgray'
                style={[
                  styles.textFieldSt,
                  { marginBottom: 0, flex: 1, marginRight: 8 },
                ]}
                autoCapitalize='none'
                onChangeValue={(value: string) =>
                  updateMemberInfo('phoneNumber', value)
                }
                onBlur={() => handleBlurField('phoneNumber')}
                value={memberInfo.phoneNumber}
              />
              <LVButton
                title={
                  isPhoneAuthVerified
                    ? trMsg('MOBILE_000411', '인증완료')
                    : isPhoneAuthRequested
                      ? trMsg('MOBILE_000572', '재전송')
                      : trMsg('MOBILE_000020', '인증요청')
                }
                disabled={!isPhoneFormatValid || isPhoneAuthVerified}
                onPress={requestPhoneAuthCode}
                buttonStyle={[
                  styles.button,
                  (!isPhoneFormatValid || isPhoneAuthVerified) &&
                    styles.buttonDisabled,
                ]}
                textStyle={{
                  color:
                    isPhoneFormatValid && !isPhoneAuthVerified
                      ? '#27A7FF'
                      : '#AEB6BF',
                }}
              />
            </View>
            <View style={styles.phoneIdGuideBox}>
              <Text style={styles.phoneIdGuideIcon}>ⓘ</Text>

              <Text style={styles.phoneIdGuideText}>
                {trMsg('MOBILE_000495', '휴대폰 번호가')}{' '}
                <Text style={styles.phoneIdGuideHighlight}>
                  {trMsg('MOBILE_000255', '로그인 아이디로 사용됩니다.')}
                </Text>
              </Text>
            </View>

            {isPhoneAuthRequested &&
              !isPhoneAuthVerified &&
              renderPhoneVerificationSection()}
          </>
        );

      case 'email':
        return (
          <TextField
            keyboardType='email-address'
            placeholder='ex. youremail@gmail.com'
            placeholderTextColor='lightgray'
            style={styles.textFieldSt}
            autoCapitalize='none'
            onChangeValue={(value: string) => updateMemberInfo('email', value)}
            onBlur={() => handleBlurField('email')}
            value={memberInfo.email}
          />
        );

      default:
        return null;
    }
  };

  const isRegisterEnabled =
    Boolean(
      memberInfo.companyCode &&
      memberInfo.phoneNumber &&
      memberInfo.pw &&
      memberInfo.pwChk &&
      memberInfo.name &&
      memberInfo.birthday &&
      memberInfo.gender,
    ) &&
    isPhoneAuthVerified &&
    pwRegex.test(memberInfo.pw) &&
    memberInfo.pw === memberInfo.pwChk &&
    isValidBirthday(memberInfo.birthday) &&
    (!memberInfo.email || emailRegex.test(memberInfo.email));

  return (
    <SafeAreaView edges={['bottom']} style={LVStyles.safeAreaView}>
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
            <View style={{ padding: 8 }}>
              {FIELD_LIST.map((field) => (
                <React.Fragment key={field.checkId}>
                  <View style={styles.labelRow}>
                    <Text style={styles.label}>
                      {field.label}
                      {field.required && (
                        <Text style={styles.required}> *</Text>
                      )}
                    </Text>

                    {renderLabelMessage(field.checkId)}
                  </View>
                  {renderTextField(field.checkId)}
                </React.Fragment>
              ))}
            </View>
          </View>
        </KeyboardAwareScrollView>
        <View style={[LVStyles.bottomButtonView]}>
          <LVButton
            title={trMsg('MOBILE_000486', '회원가입 신청')}
            disabled={!isRegisterEnabled}
            onPress={handleRegister}
            buttonStyle={{
              flex: 1,
            }}
          />
        </View>
      </View>
      {loading && <LVLoadingIndicator />}
    </SafeAreaView>
  );
};

export default SGN010201;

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
    backgroundColor: 'transparent',
    borderColor: 'lightgray',
    borderRadius: 8,
  },
  genderRow: {
    justifyContent: 'flex-start',
    marginBottom: 20,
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
  phoneAuthWrapper: {
    marginTop: -2,
    marginBottom: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E5E8EC',
    borderRadius: 10,
    backgroundColor: '#FAFBFC',
  },
  phoneAuthRow: {
    marginBottom: 8,
  },
  phoneAuthInfoBox: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  phoneAuthInfoText: {
    flex: 1,
    fontSize: 12,
    color: '#6B7280',
  },
  phoneIdGuideBox: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: -2,
    marginBottom: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#B9E2FF',
    borderRadius: 8,
    backgroundColor: '#F0F9FF',
  },
  phoneIdGuideIcon: {
    marginRight: 8,
    color: '#27A7FF',
    fontSize: 16,
    fontWeight: '700',
  },
  phoneIdGuideText: {
    flex: 1,
    color: '#5D6673',
    fontSize: 12,
    lineHeight: 18,
  },
  phoneIdGuideHighlight: {
    color: '#168EDB',
    fontWeight: '700',
  },
  required: {
    color: '#FF4D4F',
    fontWeight: '700',
  },
});
