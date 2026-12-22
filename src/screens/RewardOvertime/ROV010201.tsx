import { trMsg, useLanguageVersion } from '@/src/i18n';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import dayjs from 'dayjs';
import { Input } from '@ui-kitten/components';
import {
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
  ScrollView,
  Text,
} from '@/src/components';
import { Util } from '@/src/lib';
import { useEmpStore } from '@/src/stores/empStore';
import { useRefreshStore } from '@/src/stores/refreshStore';
import * as Action from './Action';

const ROV010201 = () => {
  useLanguageVersion();
  const movingScreen = useNavigation<any>();
  const route = useRoute<any>();
  const source = route.params?.source;
  const empInfo = useEmpStore(state => state.empInfo);
  const showStats = empInfo?.OT_TOT_TIME_DISP_YN === 'Y';
  const setLeaveRefresh = useRefreshStore(state => state.setLeaveRefresh);
  const applicant = useMemo(() => ({
    companyCode: empInfo.COMPANY_CODE ?? '', employeeId: empInfo.EMP_ID ?? '',
    name: empInfo.EMP_NAME_LC ?? empInfo.EMP_NAME ?? '',
    department: empInfo.DEPT_NAME ?? '', position: empInfo.POSITION_NAME ?? '',
  }), [empInfo]);
  const [overtimeInfo, setOvertimeInfo] = useState<Record<string, any>>(() => ({
    applicant, workDate: new Date(), start: dayjs().hour(8).minute(0).second(0).millisecond(0).toDate(),
    end: dayjs().hour(17).minute(0).second(0).millisecond(0).toDate(),
    includeEarly: false, holiday: false, duty: false, early: false, home: false,
    reason: '', remarks: '',
  }));
  const [approvalLine, setApprovalLine] = useState<Record<string, any>[]>([]);
  const [accumulatedHours, setAccumulatedHours] = useState<Record<string, number | undefined>>({});
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const requestId = useRef(0);
  const submitPending = useRef(false);
  const mount = useCallback(async () => {
    const version = ++requestId.current;
    setLoading(true);
    try {
      let raw;
      let line: Record<string, any>[] = [];
      if (source) {
        // 보상 getDetailM이 확인되지 않아 예정 목록에서 해당 신청을 조회한다.
        const rows = await Action.getList('planned', {
          S_COMPANY_CODE: applicant.companyCode, SS_COMPANY_CODE: applicant.companyCode,
          SS_EMP_ID: applicant.employeeId, SS_USER_ROLE: 'U', S_EMP_ID: applicant.employeeId, S_EMP_FLAG: 'Y',
          DATE_GUBUN: 'OT_DATE', S_ADD_DATE_FROM: source.plan.ND_DATE, S_ADD_DATE_TO: source.plan.ND_DATE, S_LINE_STATUS: '',
        });
        raw = rows.find((row: any) => String(row.JOB_NO) === String(source.plan.JOB_NO));
        if (!raw) throw new Error(trMsg('MOBILE_000710', '시간외 보상 신청을 찾을 수 없습니다.'));
        if (String(raw.EMP_ID) !== applicant.employeeId || raw.AP_STATUS !== 'W') {
          throw new Error(trMsg('MOBILE_000713', '현재 신청은 수정할 수 없습니다.'));
        }
        line = await Action.getApproval33('planned', raw);
      } else {
        raw = await Action.getClearInfo({ EMP_ID: applicant.employeeId });
      }
      const person = {
        companyCode: String(raw.COMPANY_CODE || applicant.companyCode), employeeId: String(raw.EMP_ID || applicant.employeeId),
        name: String(raw.EMP_NAME || applicant.name), department: String(raw.DEPT_NAME || applicant.department),
        position: String(raw.POSITION_NAME || applicant.position),
      };
      const plan: Record<string, any> = {
        applicant: person, source: raw, workDate: source ? date(raw.ND_DATE) : new Date(),
        start: source ? date(raw.ND_DATE, raw.START_TIME) : dayjs().hour(8).minute(0).second(0).millisecond(0).toDate(),
        end: source ? date(raw.CLOSING_DATE, raw.CLOSING_TIME) : dayjs().hour(17).minute(0).second(0).millisecond(0).toDate(),
        includeEarly: raw.XX_CHECK === 'Y', holiday: raw.HOLI_GUBUN === 'Y', duty: raw.DUTY_GUBUN === 'Y',
        early: raw.MORN_GUBUN === 'Y', home: raw.HOME_GUBUN === 'Y', reason: String(raw.REASON ?? ''), remarks: String(raw.REMARKS ?? ''),
      };
      if (!source) {
        const schedule = await Action.getUserWSEInfo(planPayload(plan));
        plan.source = { ...raw, ...schedule };
        plan.end = date(schedule.WA_END_DATE, schedule.WA_END_TIME) ?? plan.end;
        plan.holiday = schedule.HOLI_GUBUN == null ? plan.holiday : schedule.HOLI_GUBUN === 'Y';
      }
      const payload = planPayload(plan);
      const calendar = await Action.calTime('planned', payload);
      const hours = await Action.accrueTime({ ...payload, RC_WEEK: calendar.RC_WEEK, RC_MONTH: calendar.RC_MONTH });
      if (version !== requestId.current) return;
      setOvertimeInfo(plan);
      setAccumulatedHours({ week: num(hours.RC_WEEK_HOUR), month: num(hours.RC_MONTH_HOUR) });
      if (source) setApprovalLine(line);
    } catch (error) {
      if (version === requestId.current && error instanceof Error) Util.toastMsg(error.message, 'error');
    } finally {
      if (version === requestId.current) setLoading(false);
    }
  }, [applicant, source]);

  useEffect(() => {
    void mount();
    return () => { requestId.current += 1; };
  }, [mount]);

  const checkLogic = () => {
    if (!overtimeInfo.applicant.companyCode || !overtimeInfo.applicant.employeeId) {
      Util.toastMsg(trMsg('MOBILE_000682', '신청자 정보를 확인하세요.'), 'info'); return false;
    }
    if (!approvalLine.length || approvalLine.some(line => !String(line.AP_EMP_ID ?? '').trim())) {
      Util.toastMsg(trMsg('MOBILE_000002', '결재선을 선택하세요'), 'info'); return false;
    }
    if (![overtimeInfo.workDate, overtimeInfo.start, overtimeInfo.end].every(value => value instanceof Date && Number.isFinite(value.getTime()))
      || !dayjs(overtimeInfo.workDate).isSame(overtimeInfo.start, 'day')) {
      Util.toastMsg(trMsg('MOBILE_000719', '보상근무 일자와 시작일시를 확인하세요.'), 'info'); return false;
    }
    if (overtimeInfo.end <= overtimeInfo.start) {
      Util.toastMsg(trMsg('MOBILE_000720', '종료일시는 시작일시보다 늦어야 합니다.'), 'info'); return false;
    }
    if (!overtimeInfo.reason.trim()) {
      Util.toastMsg(trMsg('MOBILE_000236', '내용을 입력하세요'), 'info'); return false;
    }
    return true;
  };

  const handleSubmit = async () => {
    if (submitPending.current || !checkLogic()) return;
    submitPending.current = true;
    setLoading(true);
    try {
      const result = await Action.saveApproval('planned', planPayload({ ...overtimeInfo, approvalLine }), approvalLine);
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

  const handleBothDate = (date: Date) => {
    setOvertimeInfo(current => ({ ...current, workDate: date, start: date, end: date }));
  };
  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await mount();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <SafeAreaView edges={['bottom']} style={LVStyles.safeAreaView}>
      <View style={{ flex: 1 }}>
        <ScrollView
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
            <LVFormOfContents title={trMsg('MOBILE_000009', '종류')}>
              <View style={styles.typeListView}>
                <LVChip category='type' content={trMsg('MOBILE_000689', '시간외 보상')}
                  chipStyle={{ borderColor: '#FF9E3C' }} textStyle={{ color: '#FF9E3C' }} />
              </View>
            </LVFormOfContents>
            <View style={{ marginVertical: 12 }}>
              <LVCheckBox
                label={trMsg('MOBILE_000691', '조출포함')}
                value={overtimeInfo.includeEarly}
                onChange={includeEarly => setOvertimeInfo(current => ({ ...current, includeEarly }))}
              />
            </View>
            <LVFormOfContents title={trMsg('MOBILE_000106', '시작일시')}>
              <LVDateTimePicker
                date={overtimeInfo.start}
                setDate={handleBothDate}
              />
            </LVFormOfContents>
            <LVFormOfContents title={trMsg('MOBILE_000137', '종료일시')}>
              <LVDateTimePicker date={overtimeInfo.end} setDate={end => setOvertimeInfo(current => ({ ...current, end }))} />
            </LVFormOfContents>
            {showStats && (
              <>
                <LVFormOfContents title={trMsg('MOBILE_000052', '주누적')}>
                  <Text>
                    {trMsg('MOBILE_000001', '총 {value1} 시간', {
                      value1: accumulatedHours.week || '0',
                    })}
                  </Text>
                </LVFormOfContents>
                <LVFormOfContents title={trMsg('MOBILE_000046', '월누적')}>
                  <Text>
                    {trMsg('MOBILE_000001', '총 {value1} 시간', {
                      value1: accumulatedHours.month || '0',
                    })}
                  </Text>
                </LVFormOfContents>
              </>
            )}
            <LVFormOfContents title={trMsg('MOBILE_000556', '내용')}>
              <Input
                placeholder={trMsg(
                  'MOBILE_000341',
                  '시간외 근무 사유를 입력하세요. (최대 150자)',
                )}
                value={overtimeInfo.reason}
                maxLength={150}
                onChangeText={(p) => {
                  setOvertimeInfo({
                    ...overtimeInfo,
                    reason: p,
                  });
                }}
                size='large'
                style={{ backgroundColor: '#FFF' }}
                textStyle={styles.multilineInput}
                multiline={true}
              />
            </LVFormOfContents>
            <LVFormOfContents title={trMsg('MOBILE_000566', '비고')}>
              <Input
                placeholder={trMsg('MOBILE_000290', '비고를 입력해주세요.')}
                value={overtimeInfo.remarks}
                onChangeText={remarks => setOvertimeInfo(current => ({ ...current, remarks }))}
                size='large'
                style={{ backgroundColor: '#FFF' }}
                textStyle={styles.multilineInput}
                multiline
              />
            </LVFormOfContents>
          </View>
        </ScrollView>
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
export default ROV010201;

const styles = StyleSheet.create({
  container: {
    padding: 16,
    borderBottomWidth: 1,
    borderTopWidth: 1,
    borderColor: '#D5DCE5',
  },
  typeListView: {
    display: 'flex',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  multilineInput: {
    color: '#373747',
    minHeight: 100,
    textAlignVertical: 'top', // Android에서 상단 정렬
  },
});

// 화면 표시 및 요청 필드 변환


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

const planPayload = (plan: Record<string, any>): Record<string, any> => {
  return {
    ...plan.source, ...scope(plan.applicant), COMPANY_CODE: plan.applicant.companyCode,
    EMP_ID: plan.applicant.employeeId, EMP_NAME: plan.applicant.name,
    DEPT_NAME: plan.applicant.department, POSITION_NAME: plan.applicant.position,
    ND_TYPE: 'T', ND_DATE: dayjs(plan.workDate).format('YYYYMMDD'),
    START_TIME: dayjs(plan.start).format('HHmm'), CLOSING_DATE: dayjs(plan.end).format('YYYYMMDD'),
    CLOSING_TIME: dayjs(plan.end).format('HHmm'), XX_CHECK: plan.includeEarly ? 'Y' : 'N',
    HOLI_GUBUN: plan.holiday ? 'Y' : 'N', DUTY_GUBUN: plan.duty ? 'Y' : 'N',
    MORN_GUBUN: plan.early ? 'Y' : 'N', HOME_GUBUN: plan.home ? 'Y' : 'N',
    REASON: plan.reason, REMARKS: plan.remarks,
  };
};
