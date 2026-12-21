import { trMsg, useLanguageVersion } from '@/src/i18n';
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useEmpStore } from '@/src/stores/empStore';
import { useLoginStore } from '@/src/stores/loginStore';
import { useRefreshStore } from '@/src/stores/refreshStore';
import { useSessionStore } from '@/src/stores/sessionStore';

import {
  KeyboardAwareScrollView,
  LVApprLineForm,
  LVButton,
  LVCheckBox,
  LVChip,
  LVConfirmIndicator,
  LVDateTimePicker,
  LVFormOfContents,
  LVLoadingIndicator,
  LVStyles,
  RefreshControl,
  SafeAreaView,
  Text,
} from '@/src/components';
import { Util } from '@/src/lib';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { Input } from '@ui-kitten/components';
import dayjs from 'dayjs';
import 'dayjs/locale/ko';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import * as Action from './Action';
dayjs.extend(customParseFormat);

type RootStackParamList = {
  DetailScreen: undefined;
};
type DetailScreenRouteProp = RouteProp<RootStackParamList, 'DetailScreen'>;

const OVT010202 = () => {
  useLanguageVersion();
  const movingScreen = useNavigation();
  const route = useRoute<DetailScreenRouteProp>();
  const loginInfo = useLoginStore((state) => state.loginInfo);
  const setLoginInfo = useLoginStore((state) => state.setLoginInfo);
  const sessionInfo = useSessionStore((state) => state.sessionInfo);
  const setSessionInfo = useSessionStore((state) => state.setSessionInfo);
  const empInfo = useEmpStore((state) => state.empInfo);
  const showStats = empInfo?.OT_TOT_TIME_DISP_YN === 'Y';
  const setEmpInfo = useEmpStore((state) => state.setEmpInfo);
  const setLeaveRefresh = useRefreshStore((state) => state.setLeaveRefresh);

  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [approvalLine, setApprovalLine] = useState([]);
  const [fromDateTime, setFromDateTime] = useState<Date>(new Date());
  const [toDateTime, setToDateTime] = useState<Date>(new Date());
  const [isChange, setIsChange] = useState(false);
  const [changeReason, setChangeReason] = useState('');

  const [overtimeInfo, setOvertimeInfo] = useState({}); // 시간외 결재문서 정보
  const [dt, setDt] = useState({});
  const [accumulatedHours, setAccumulatedHours] = useState({});
  const [otHours, setOtHours] = useState({});

  const ndType = route?.params?.ND_TYPE;
  const ndDate = route?.params?.ND_DATE; // 시작일자
  const startTime = route?.params?.START_TIME; // 시작시간
  const normalOffTime = route?.params?.NORMAL_OFF_TIME; // 정규퇴근시간
  const closingDate = route?.params?.CLOSING_DATE; // 종료일자
  const closingTime = route?.params?.CLOSING_TIME; // 종료일시

  const confirmNDSdate = route?.params?.CONFIRM_NDS_DATE;
  const confirmNDSTime = route?.params?.CONFIRM_NDS_TIME;
  const confrimNDEDate = route?.params?.CONFIRM_NDE_DATE;
  const confrimNDETime = route?.params?.CONFIRM_NDE_TIME;

  const planSDateTime = // @@ '연장'인 경우, 연장시작시간 가져오는 로직으로 수정 필요!!! (현재는 정규퇴근시간으로 보여줌.)
    ndType !== 'OT'
      ? Util.convertDateTime(ndDate, startTime)
      : ndDate !== closingDate && normalOffTime < closingTime
        ? Util.convertDateTime(closingDate, normalOffTime)
        : Util.convertDateTime(ndDate, normalOffTime);
  const planEDateTime = Util.convertDateTime(closingDate, closingTime);
  const confirmSDateTime =
    ndType !== 'OT'
      ? Util.convertDateTime(confirmNDSdate, confirmNDSTime)
      : confirmNDSdate !== confrimNDEDate && normalOffTime < confrimNDETime
        ? Util.convertDateTime(confrimNDEDate, normalOffTime)
        : Util.convertDateTime(confirmNDSdate, normalOffTime);
  const confirmEDateTime = Util.convertDateTime(confrimNDEDate, confrimNDETime);

  useEffect(() => {
    mount();
  }, []);

  const mount = async () => {
    setLoading(true);
    const detail = await Action.getDetailM('nc', route?.params);
    let apprLine = await Action.getApproval33(detail);

    const res = {
      ...route?.params,
      ...detail,
      APPR_LINE: apprLine,
      ND_TYPE: detail?.ND_TYPE,
      ND_TYPE_NAME: detail?.ND_TYPE_NAME,
      ND_DATE: detail?.APPLY_START_DATE,
      START_TIME: detail?.APPLY_START_TIME,
      CLOSING_DATE: detail?.APPLY_END_DATE,
      CLOSING_TIME: detail?.APPLY_END_TIME,
    };
    setDt(res);
    setApprovalLine(res?.APPR_LINE);

    const hours1 = await Action.getAccumulatedHours('nc', res);
    setAccumulatedHours(hours1);
    const hours2 = await Action.calTime(res);
    setOtHours(hours2);
    setFromDateTime(
      dayjs(res?.ND_DATE + res?.START_TIME, 'YYYYMMDDHHmm').toDate(),
    );
    setToDateTime(
      dayjs(res?.CLOSING_DATE + res?.CLOSING_TIME, 'YYYYMMDDHHmm').toDate(),
    );

    setLoading(false);
  };

  /* 시간 체크 */
  const changeFrom = async (value) => {
    setLoading(true);
    setFromDateTime(value);
    const payload = {
      ...dt,
      ND_DATE: dayjs(value).format('YYYYMMDD'),
      START_TIME: dayjs(value).format('HHmm'),
      CLOSING_DATE: dayjs(toDateTime).format('YYYYMMDD'),
      CLOSING_TIME: dayjs(toDateTime).format('HHmm'),
    };
    const hours2 = await Action.calTime(payload);
    setOtHours(hours2);
    setLoading(false);
  };

  const changeTo = async (value) => {
    setLoading(true);
    setToDateTime(value);
    const payload = {
      ...dt,
      ND_DATE: dayjs(fromDateTime).format('YYYYMMDD'),
      START_TIME: dayjs(fromDateTime).format('HHmm'),
      CLOSING_DATE: dayjs(value).format('YYYYMMDD'),
      CLOSING_TIME: dayjs(value).format('HHmm'),
    };
    const hours2 = await Action.calTime(payload);
    setOtHours(hours2);
    setLoading(false);
  };
  /**
   * 비즈니스 로직 확인용
   */
  const checkLogic = async () => {
    if (Util.isEmpty(approvalLine)) {
      Util.toastMsg(trMsg('MOBILE_000002', '결재선을 선택하세요'), 'info');
      return false;
    }
    if (isChange && Util.isEmpty(changeReason)) {
      Util.toastMsg(trMsg('MOBILE_000278', '변경사유를 입력하세요'), 'info');
      return false;
    }

    return true;
  };

  const handleSubmit = async () => {
    const isCheck = await checkLogic();
    if (!isCheck) {
      return;
    }

    const changeInfo = {
      NC_CHANGE_REASON: isChange ? changeReason : '',
      ND_DATE: dayjs(fromDateTime).format('YYYYMMDD'),
      START_TIME: dayjs(fromDateTime).format('HHmm'),
      CLOSING_DATE: dayjs(toDateTime).format('YYYYMMDD'),
      CLOSING_TIME: dayjs(toDateTime).format('HHmm'),
    };

    const payload = {
      ...dt,
      APPLY_WEEK_HOUR: String(
        accumulatedHours?.NC_WEEK_HOUR + otHours?.OVER_TIME,
      ),
      APPLY_MONTH_HOUR: String(
        accumulatedHours?.NC_MONTH_HOUR + otHours?.OVER_TIME,
      ),
      APPLY_HOUR_W: String(otHours?.OVER_TIME),
      ...(isChange ? changeInfo : {}),
    };
    setLoading(true);
    const result = await Action.saveApproval('nc', payload, approvalLine);
    setLeaveRefresh(true);
    setLoading(false);
    if (result.TYPE === 1) {
      setConfirming(true);
      setTimeout(() => {
        setConfirming(false);
        movingScreen.goBack();
      }, 1200);
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    setTimeout(() => {
      mount();
      setRefreshing(false);
    }, 1000);
  };

  return (
    <SafeAreaView edges={['bottom']} style={LVStyles.safeAreaView}>
      <View style={{ flex: 1 }}>
        <KeyboardAwareScrollView
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps='handled'
          enableOnAndroid
          extraScrollHeight={150}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
          }
        >
          <View style={styles.container}>
            <LVFormOfContents
              title={trMsg('MOBILE_000550', '결재선')}
              children={
                <LVApprLineForm
                  approvalLine={approvalLine}
                  setApprovalLine={setApprovalLine}
                />
              }
            />
            <LVFormOfContents
              title={trMsg('MOBILE_000115', '예정번호')}
              children={
                <View style={[LVStyles.row, { flex: 1 }]}>
                  <Text style={{ fontWeight: '500' }}>{dt?.JOB_NO}</Text>
                  <LVChip
                    category='apprStatus'
                    title={dt?.AP_STATUS_NAME}
                    code={dt?.AP_STATUS}
                  />
                </View>
              }
            />
            <LVFormOfContents
              title={trMsg('MOBILE_000583', '예정시간')}
              children={
                <Text style={styles.dateTimeText}>
                  {planSDateTime} ~ {planEDateTime}
                </Text>
              }
            />
            <LVFormOfContents
              title={trMsg('MOBILE_000009', '종류')}
              children={
                <LVChip
                  category='type'
                  content={dt?.ND_TYPE_NM}
                  chipStyle={styles.typeChip}
                  textStyle={{ color: '#FF9E3C' }}
                />
              }
            />
            {showStats && (
              <>
                <LVFormOfContents
                  title={trMsg('MOBILE_000052', '주누적')}
                  children={
                    <Text style={{ fontWeight: '700' }}>
                      {dt?.NC_WEEK_HOUR
                        ? trMsg('MOBILE_000001', '총 {value1} 시간', {
                            value1: dt?.NC_WEEK_HOUR || 0,
                          })
                        : trMsg('MOBILE_000001', '총 {value1} 시간', {
                            value1: accumulatedHours?.NC_WEEK_HOUR || 0,
                          })}
                    </Text>
                  }
                />
                <LVFormOfContents
                  title={trMsg('MOBILE_000046', '월누적')}
                  children={
                    <Text style={{ fontWeight: '700' }}>
                      {dt?.NC_MONTH_HOUR
                        ? trMsg('MOBILE_000001', '총 {value1} 시간', {
                            value1: dt?.NC_MONTH_HOUR || 0,
                          })
                        : trMsg('MOBILE_000001', '총 {value1} 시간', {
                            value1: accumulatedHours?.NC_MONTH_HOUR || 0,
                          })}
                    </Text>
                  }
                />
              </>
            )}
            <LVFormOfContents
              title={trMsg('MOBILE_000556', '내용')}
              children={<Text style={{ fontWeight: '700' }}>{dt?.REASON}</Text>}
            />

            <LVFormOfContents
              title={trMsg('MOBILE_000353', '앱출퇴근')}
              children={
                <Text style={styles.dateTimeText}>
                  {Util.convertDateTime(dt?.WA_START_DATE, dt?.WA_START_TIME)}
                  {' ~ '}
                  {Util.convertDateTime(dt?.WA_END_DATE, dt?.WA_END_TIME)}
                </Text>
              }
            />
            <LVFormOfContents
              title={trMsg('MOBILE_000106', '시작일시')}
              children={
                isChange ? (
                  <LVDateTimePicker
                    date={fromDateTime}
                    setDate={(e) => changeFrom(e)}
                  />
                ) : (
                  <Text style={styles.dateTimeText}>
                    {Util.convertDateTime(dt?.ND_DATE, dt?.START_TIME) || '-'}
                  </Text>
                )
              }
            />
            <LVFormOfContents
              title={trMsg('MOBILE_000137', '종료일시')}
              children={
                isChange ? (
                  <LVDateTimePicker
                    date={toDateTime}
                    setDate={(e) => changeTo(e)}
                  />
                ) : (
                  <Text style={styles.dateTimeText}>
                    {Util.convertDateTime(dt?.CLOSING_DATE, dt?.CLOSING_TIME) ||
                      '-'}
                  </Text>
                )
              }
            />
            <LVFormOfContents
              title={trMsg('MOBILE_000346', '신청시간')}
              children={
                <Text style={{ fontWeight: '700' }}>
                  {dt?.NC_HOUR
                    ? trMsg('MOBILE_000071', '{value1} 시간', {
                        value1: dt?.NC_HOUR || 0,
                      })
                    : trMsg('MOBILE_000071', '{value1} 시간', {
                        value1: otHours?.OVER_TIME || 0,
                      })}
                </Text>
              }
            />
            <View
              style={{
                height: 48,
                justifyContent: 'center',
                width: '50%',
              }}
            >
              <LVCheckBox
                label={trMsg('MOBILE_000482', '확정시간변경')}
                value={isChange}
                onChange={setIsChange}
              />
            </View>
            {isChange && (
              <LVFormOfContents
                title={trMsg('MOBILE_000277', '변경사유')}
                children={
                  <Input
                    placeholder={trMsg(
                      'MOBILE_000279',
                      '변경사유를 입력하세요.',
                    )}
                    value={changeReason}
                    onChangeText={(p) => {
                      setChangeReason(p);
                    }}
                    size='large'
                    style={{ backgroundColor: '#FFF' }}
                    textStyle={styles.multilineInput}
                    multiline={true}
                  />
                }
              />
            )}
          </View>
        </KeyboardAwareScrollView>
        <View style={LVStyles.bottomButtonView}>
          {/* 최초 상신 */}
          <LVButton
            title={trMsg('MOBILE_000004', '신청하기')}
            onPress={handleSubmit}
            buttonStyle={LVStyles.defaultButton}
          />
        </View>
      </View>
      {loading && <LVLoadingIndicator />}
      {confirming && <LVConfirmIndicator />}
    </SafeAreaView>
  );
};
export default OVT010202;

const styles = StyleSheet.create({
  container: {
    padding: 16,
    borderBottomWidth: 1,
    borderTopWidth: 1,
    borderColor: '#D5DCE5',
    marginBottom: 200,
  },
  dateTimeText: {
    fontWeight: '700',
    color: '#ABBACD',
  },
  typeChip: {
    borderColor: '#FF9E3C',
    backgroundColor: '#FFF7EF',
    maxWidth: 100,
  },
  multilineInput: {
    color: '#373747',
    minHeight: 100,
    textAlignVertical: 'top', // Android에서 상단 정렬
  },
});
