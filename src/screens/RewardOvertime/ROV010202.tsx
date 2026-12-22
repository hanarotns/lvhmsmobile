import dayjs from 'dayjs';
import { trMsg, useLanguageVersion } from '@/src/i18n';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Input } from '@ui-kitten/components';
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
import { useEmpStore } from '@/src/stores/empStore';
import { useRefreshStore } from '@/src/stores/refreshStore';
import * as Action from './Action';

const ROV010202 = () => {
  useLanguageVersion();
  const movingScreen = useNavigation<any>();
  const setLeaveRefresh = useRefreshStore(state => state.setLeaveRefresh);
  const empInfo = useEmpStore(state => state.empInfo);
  const showStats = empInfo?.OT_TOT_TIME_DISP_YN === 'Y';
  const route = useRoute<any>();
  const source = route.params.source;
  const [dt, setDt] = useState<Record<string, any>>();
  const [approvalLine, setApprovalLine] = useState<Record<string, any>[]>([]);
  const [isChange, setIsChange] = useState(false);
  const [fromDateTime, setFromDateTime] = useState(new Date());
  const [toDateTime, setToDateTime] = useState(new Date());
  const [changeReason, setChangeReason] = useState('');
  const [accumulatedHours, setAccumulatedHours] = useState<Record<string, number | undefined>>({});
  const [calculating, setCalculating] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const requestId = useRef(0);
  const submitPending = useRef(false);
  const calculationVersion = useRef(0);
  const mount = useCallback(async () => {
    const version = ++requestId.current;
    setLoading(true);
    calculationVersion.current += 1;
    setCalculating(false);
    try {
      const query = {
        ...scope(source.viewer), S_EMP_ID: source.viewer.employeeId, S_EMP_FLAG: 'Y', DATE_GUBUN: 'OT_DATE',
        S_ADD_DATE_FROM: source.plan.ND_DATE, S_ADD_DATE_TO: source.plan.ND_DATE, S_LINE_STATUS: '',
      };
      // 보상 getDetailM이 확인되지 않아 예정·확정 목록에서 해당 신청을 조회한다.
      const [plans, confirmations] = await Promise.all([Action.getList('planned', query), Action.getList('confirmed', query)]);
      const plan = plans.find((row: any) => String(row.JOB_NO) === String(source.plan.JOB_NO));
      let raw = confirmations.find((row: any) => String(row.JOB_NO) === String(source.plan.JOB_NO));
      if (!plan) throw new Error(trMsg('MOBILE_000710', '시간외 보상 신청을 찾을 수 없습니다.'));
      if (!raw) throw new Error(trMsg('MOBILE_000373', '예정 결재가 완료되어야 신청가능합니다.'));
      const line = await Action.getApproval33('confirmed', raw);
      if (!raw.CONFIRM_JOB_NO) {
        const onTime = await Action.getOnTime({ ...raw, ...scope(source.viewer), COMPANY_CODE: plan.COMPANY_CODE, EMP_ID: plan.EMP_ID });
        raw = { ...raw, ...onTime, START_TIME_P: onTime.START_TIME || raw.START_TIME };
      }
      raw = {
        ...raw,
        XX_CHECK: raw.XX_CHECK ?? plan.XX_CHECK,
        REMARKS: raw.REMARKS ?? plan.REMARKS,
        HOLI_GUBUN: raw.HOLI_GUBUN ?? plan.HOLI_GUBUN,
      };
      if (version !== requestId.current) return;
      const result: Record<string, any> = {
        source: { plan, confirmation: raw, viewer: source.viewer }, planId: String(plan.JOB_NO), confirmationId: raw.CONFIRM_JOB_NO,
        planStatus: plan.AP_STATUS, planStatusName: plan.AP_STATUS_NAME, confirmationStatus: raw.AP_STATUS,
        plan: { start: date(plan.ND_DATE, plan.START_TIME), end: date(plan.CLOSING_DATE, plan.CLOSING_TIME), reason: String(plan.REASON ?? '') },
        actualStart: date(raw.WA_START_DATE || plan.ND_DATE, raw.WA_START_TIME),
        actualEnd: date(raw.WA_END_DATE || plan.CLOSING_DATE, raw.WA_END_TIME),
        confirmedStart: date(raw.CONFIRM_NDS_DATE, raw.CONFIRM_NDS_TIME), confirmedEnd: date(raw.CONFIRM_NDE_DATE, raw.CONFIRM_NDE_TIME),
        suggestedStart: date(raw.APPLY_START_DATE, raw.APPLY_START_TIME || raw.START_TIME),
        suggestedEnd: date(raw.APPLY_END_DATE, raw.APPLY_END_TIME || raw.CLOSING_TIME),
        changeReason: String(raw.RC_CHANGE_REASON ?? ''), approvalLine: line,
      };
      const start = result.confirmedStart ?? result.suggestedStart ?? result.actualStart ?? result.plan.start;
      const end = result.confirmedEnd ?? result.suggestedEnd ?? result.actualEnd ?? result.plan.end;
      const changeTime = raw.CHANGE_CHECK === 'Y';
      const currentStart = changeTime ? start : result.suggestedStart ?? result.actualStart;
      const currentEnd = changeTime ? end : result.suggestedEnd ?? result.actualEnd;
      let hours: Record<string, number | undefined> = {};
      if (raw.CONFIRM_JOB_NO) {
        const requested = num(raw.RC_HOUR), weekTotal = num(raw.RC_WEEK_HOUR), monthTotal = num(raw.RC_MONTH_HOUR);
        if (requested == null || weekTotal == null || monthTotal == null) throw new Error(trMsg('MOBILE_000712', '계산된 보상시간을 확인할 수 없습니다.'));
        hours = { requested, weekTotal, monthTotal, week: weekTotal - requested, month: monthTotal - requested };
      } else if (validDate(currentStart) && validDate(currentEnd) && currentEnd > currentStart) {
        const payload = confirmationPayload({ source: result.source, start: currentStart, end: currentEnd, changeTime, changeReason: result.changeReason });
        const accumulated = await Action.weekTime(payload);
        if (!payload.ON_TIME || !payload.WORK_CODE) throw new Error(trMsg('MOBILE_000712', '계산된 보상시간을 확인할 수 없습니다.'));
        const calculated = await Action.calTime('confirmed', payload);
        const week = num(accumulated.RC_WEEK_HOUR), month = num(accumulated.RC_MONTH_HOUR), requested = num(calculated.OVER_TIME);
        if (week == null || month == null || requested == null) throw new Error(trMsg('MOBILE_000712', '계산된 보상시간을 확인할 수 없습니다.'));
        hours = { week, month, requested, weekTotal: week + requested, monthTotal: month + requested };
      }
      if (version !== requestId.current) return;
      setDt(result);
      setApprovalLine(result.approvalLine);
      setFromDateTime(start);
      setToDateTime(end);
      setIsChange(changeTime);
      setChangeReason(result.changeReason ?? '');
      setAccumulatedHours(hours);
    } catch (error) {
      if (version === requestId.current && error instanceof Error) Util.toastMsg(error.message, 'error');
    } finally {
      if (version === requestId.current) setLoading(false);
    }
  }, [source]);

  useEffect(() => {
    void mount();
    return () => { requestId.current += 1; calculationVersion.current += 1; };
  }, [mount]);

  const changeHours = async (start: Date, end: Date) => {
    const version = ++calculationVersion.current;
    if (!dt || !validDate(start) || !validDate(end) || end <= start) {
      setAccumulatedHours(current => ({ ...current, requested: undefined, weekTotal: undefined, monthTotal: undefined }));
      setCalculating(false);
      return;
    }
    setCalculating(true);
    try {
      const payload = confirmationPayload({ source: dt.source, start, end, changeTime: true, changeReason });
      if (!payload.ON_TIME || !payload.WORK_CODE) {
        const schedule = await Action.getOnTime(payload);
        payload.ON_TIME = schedule.ON_TIME;
        payload.WORK_CODE = schedule.WORK_CODE ?? payload.WORK_CODE;
        if (version !== calculationVersion.current) return;
        setDt(current => current ? { ...current, source: { ...current.source, confirmation: {
          ...current.source.confirmation, ON_TIME: payload.ON_TIME, WORK_CODE: payload.WORK_CODE,
        } } } : current);
      }
      if (!payload.ON_TIME || !payload.WORK_CODE) throw new Error(trMsg('MOBILE_000712', '계산된 보상시간을 확인할 수 없습니다.'));
      const result = await Action.calTime('confirmed', payload);
      const requested = num(result.OVER_TIME), { week, month } = accumulatedHours;
      if (requested == null || week == null || month == null) throw new Error(trMsg('MOBILE_000712', '계산된 보상시간을 확인할 수 없습니다.'));
      if (version === calculationVersion.current) setAccumulatedHours({ week, month, requested, weekTotal: week + requested, monthTotal: month + requested });
    } catch (error) {
      if (version === calculationVersion.current && error instanceof Error) Util.toastMsg(error.message, 'error');
    } finally {
      if (version === calculationVersion.current) setCalculating(false);
    }
  };

  const changeFrom = async (value: Date) => {
    setFromDateTime(value);
    await changeHours(value, toDateTime);
  };
  const changeTo = async (value: Date) => {
    setToDateTime(value);
    await changeHours(fromDateTime, value);
  };

  const candidate = useMemo<Record<string, any> | undefined>(() => {
    if (!dt) return;
    const currentStart = isChange ? fromDateTime : dt.suggestedStart ?? dt.actualStart;
    const currentEnd = isChange ? toDateTime : dt.suggestedEnd ?? dt.actualEnd;
    if (!currentStart || !currentEnd || !Number.isFinite(currentStart.getTime()) || !Number.isFinite(currentEnd.getTime()) || currentEnd <= currentStart) return;
    return { planId: dt.planId, source: dt.source, changeTime: isChange, start: currentStart, end: currentEnd, changeReason: changeReason, approvalLine };
  }, [approvalLine, isChange, dt, toDateTime, changeReason, fromDateTime]);
  const checkLogic = () => {
    if (!dt) return;
    if (!approvalLine.length || approvalLine.some(line => !String(line.AP_EMP_ID ?? '').trim())) {
      Util.toastMsg(trMsg('MOBILE_000002', '결재선을 선택하세요'), 'info'); return;
    }
    if (!candidate) {
      Util.toastMsg(trMsg('MOBILE_000681', '결재 완료 여부와 실제 출퇴근 시간을 확인하세요.'), 'info'); return;
    }
    if (isChange && !changeReason.trim()) {
      Util.toastMsg(trMsg('MOBILE_000278', '변경사유를 입력하세요'), 'info'); return;
    }
    return { ...candidate, changeReason: isChange ? changeReason : '' };
  };

  const handleSubmit = async () => {
    if (submitPending.current || !dt) return;
    const value = checkLogic();
    if (!value) return;
    submitPending.current = true;
    setLoading(true);
    try {
      const payload = {
        ...confirmationPayload({ ...value, source: dt.source }),
        APPLY_HOUR_W: accumulatedHours.requested, APPLY_HOUR_M: accumulatedHours.requested,
        APPLY_WEEK_HOUR: accumulatedHours.weekTotal, APPLY_MONTH_HOUR: accumulatedHours.monthTotal,
      };
      const result = await Action.saveApproval('confirmed', payload, approvalLine);
      if (result?.TYPE !== 1) return;
      setLeaveRefresh(true);
      setConfirming(true);
      setTimeout(() => {
        setConfirming(false);
        movingScreen.goBack();
      }, 1200);
    } catch (error) {
      Util.toastMsg(error instanceof Error ? error.message : trMsg('MOBILE_000701', '처리하지 못했습니다. 다시 시도해주세요.'), 'error');
    } finally {
      submitPending.current = false;
      setLoading(false);
    }
  };
  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await mount();
    } finally {
      setRefreshing(false);
    }
  };

  const planSDateTime = Util.convertDateTime(dt?.source.plan.ND_DATE, dt?.source.plan.START_TIME);
  const holidayFlag = dt?.source.confirmation.HOLI_GUBUN ?? dt?.source.plan.HOLI_GUBUN;
  const planEDateTime = Util.convertDateTime(dt?.source.plan.CLOSING_DATE, dt?.source.plan.CLOSING_TIME);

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
            <LVFormOfContents title={trMsg('MOBILE_000550', '결재선')}>
              <LVApprLineForm
                approvalLine={approvalLine}
                setApprovalLine={setApprovalLine}
              />
            </LVFormOfContents>
            <LVFormOfContents title={trMsg('MOBILE_000115', '예정번호')}>
              <View style={[LVStyles.row, { flex: 1 }]}>
                <Text style={{ fontWeight: '500' }}>{dt?.planId}</Text>
                <LVChip
                  category='apprStatus'
                  title={dt?.planStatusName}
                  code={dt?.planStatus}
                />
              </View>
            </LVFormOfContents>
            <LVFormOfContents title={trMsg('MOBILE_000583', '예정시간')}>
              <Text style={styles.dateTimeText}>
                {planSDateTime} ~ {planEDateTime}
              </Text>
            </LVFormOfContents>
            <LVFormOfContents title={trMsg('MOBILE_000722', '평일/휴일')}>
              <Text style={{ fontWeight: '700' }}>
                {holidayFlag === 'Y' ? trMsg('MOBILE_000645', '휴일')
                  : holidayFlag === 'N' ? trMsg('MOBILE_000723', '평일') : '-'}
              </Text>
            </LVFormOfContents>
            <LVFormOfContents title={trMsg('MOBILE_000009', '종류')}>
              <LVChip
                category='type'
                content={trMsg('MOBILE_000689', '시간외 보상')}
                chipStyle={styles.typeChip}
                textStyle={{ color: '#FF9E3C' }}
              />
            </LVFormOfContents>
            {showStats && (
              <>
                <LVFormOfContents title={trMsg('MOBILE_000052', '주누적')}>
                  <Text style={{ fontWeight: '700' }}>
                    {dt?.source.confirmation.RC_WEEK_HOUR
                      ? trMsg('MOBILE_000001', '총 {value1} 시간', {
                          value1: dt?.source.confirmation.RC_WEEK_HOUR || 0,
                        })
                      : trMsg('MOBILE_000001', '총 {value1} 시간', {
                          value1: accumulatedHours.week || 0,
                        })}
                  </Text>
                </LVFormOfContents>
                <LVFormOfContents title={trMsg('MOBILE_000046', '월누적')}>
                  <Text style={{ fontWeight: '700' }}>
                    {dt?.source.confirmation.RC_MONTH_HOUR
                      ? trMsg('MOBILE_000001', '총 {value1} 시간', {
                          value1: dt?.source.confirmation.RC_MONTH_HOUR || 0,
                        })
                      : trMsg('MOBILE_000001', '총 {value1} 시간', {
                          value1: accumulatedHours.month || 0,
                        })}
                  </Text>
                </LVFormOfContents>
              </>
            )}
            <LVFormOfContents title={trMsg('MOBILE_000556', '내용')}>
              <Text style={{ fontWeight: '700' }}>{dt?.plan.reason}</Text>
            </LVFormOfContents>

            <LVFormOfContents title={trMsg('MOBILE_000353', '앱출퇴근')}>
              <Text style={styles.dateTimeText}>
                {Util.convertDateTime(dt?.source.confirmation.WA_START_DATE, dt?.source.confirmation.WA_START_TIME)}
                {' ~ '}
                {Util.convertDateTime(dt?.source.confirmation.WA_END_DATE, dt?.source.confirmation.WA_END_TIME)}
              </Text>
            </LVFormOfContents>
            <LVFormOfContents title={trMsg('MOBILE_000106', '시작일시')}>
              {isChange ? (
                <LVDateTimePicker
                  date={fromDateTime}
                  setDate={(e) => changeFrom(e)}
                />
              ) : (
                <Text style={styles.dateTimeText}>
                  {dateText(dt?.suggestedStart ?? dt?.actualStart)}
                </Text>
              )}
            </LVFormOfContents>
            <LVFormOfContents title={trMsg('MOBILE_000137', '종료일시')}>
              {isChange ? (
                <LVDateTimePicker
                  date={toDateTime}
                  setDate={(e) => changeTo(e)}
                />
              ) : (
                <Text style={styles.dateTimeText}>
                  {dateText(dt?.suggestedEnd ?? dt?.actualEnd)}
                </Text>
              )}
            </LVFormOfContents>
            <LVFormOfContents title={trMsg('MOBILE_000346', '신청시간')}>
              <Text style={{ fontWeight: '700' }}>
                {dt?.source.confirmation.RC_HOUR
                  ? trMsg('MOBILE_000071', '{value1} 시간', {
                      value1: dt?.source.confirmation.RC_HOUR || 0,
                    })
                  : trMsg('MOBILE_000071', '{value1} 시간', {
                      value1: accumulatedHours.requested || 0,
                    })}
              </Text>
            </LVFormOfContents>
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
              <LVFormOfContents title={trMsg('MOBILE_000277', '변경사유')}>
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
              </LVFormOfContents>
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
      {(loading || calculating) && <LVLoadingIndicator />}
      {confirming && <LVConfirmIndicator />}
    </SafeAreaView>
  );
};
export default ROV010202;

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

// 화면 표시 및 요청 필드 변환
const validDate = (date: Date | undefined): date is Date => {
  return date instanceof Date && Number.isFinite(date.getTime());
};



const dateText = (date?: Date) => date && Number.isFinite(date.getTime()) ? dayjs(date).format('YYYY-MM-DD HH:mm') : '-';



const num = (value: unknown): number | undefined => {
  if (value == null || value === '') return undefined;
  const result = Number(value);
  return Number.isFinite(result) ? result : undefined;
};

const date = (dateValue: unknown, timeValue: unknown = '0000'): Date | undefined => {
  const day = String(dateValue ?? '').replace(/\D/g, '').slice(0, 8);
  const time = String(timeValue ?? '').replace(/\D/g, '').padStart(4, '0').slice(0, 4);
  if (day.length !== 8 || !String(timeValue ?? '')) return undefined;
  const result = new Date(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6, 8), +time.slice(0, 2), +time.slice(2, 4));
  return Number.isFinite(result.getTime()) ? result : undefined;
};

const scope = (person: Record<string, string>) => ({
  S_COMPANY_CODE: person.companyCode, SS_COMPANY_CODE: person.companyCode,
  SS_EMP_ID: person.employeeId, SS_USER_ROLE: 'U',
});

const confirmationPayload = (confirmation: Record<string, any>) => {
  const raw = confirmation.source.confirmation;
  if (!raw) throw new Error(trMsg('MOBILE_000711', '확정 신청 정보를 확인하세요.'));
  return {
    ...raw, ...scope(confirmation.source.viewer),
    COMPANY_CODE: confirmation.source.plan.COMPANY_CODE || confirmation.source.viewer.companyCode,
    EMP_ID: confirmation.source.plan.EMP_ID,
    H_JOB_NO: raw.H_JOB_NO ?? confirmation.source.plan.JOB_NO,
    ND_DATE_P: confirmation.source.plan.ND_DATE, START_TIME_P: raw.START_TIME_P || confirmation.source.plan.START_TIME,
    CLOSING_DATE_P: confirmation.source.plan.CLOSING_DATE, CLOSING_TIME_P: confirmation.source.plan.CLOSING_TIME,
    ND_TYPE: 'T', ND_DATE: dayjs(confirmation.start).format('YYYYMMDD'), START_TIME: dayjs(confirmation.start).format('HHmm'),
    CLOSING_DATE: dayjs(confirmation.end).format('YYYYMMDD'), CLOSING_TIME: dayjs(confirmation.end).format('HHmm'),
    CHANGE_CHECK: confirmation.changeTime ? 'Y' : 'N', RC_CHANGE_REASON: confirmation.changeReason,
  };
};
