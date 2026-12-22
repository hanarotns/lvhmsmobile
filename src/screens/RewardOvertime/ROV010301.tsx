import { getApproverActions } from '../Common/approval';
import dayjs from 'dayjs';
import { trMsg, useLanguageVersion } from '@/src/i18n';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Input } from '@ui-kitten/components';
import {
  LVApplicantInfo,
  LVApprLine,
  LVButton,
  LVChip,
  LVCheckBox,
  LVConfirmIndicator,
  LVFormOfContents,
  LVLoadingIndicator,
  LVModal,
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
import * as COMAction from '../Common/Action';

const ROV010301 = () => {
  useLanguageVersion();
  const movingScreen = useNavigation<any>();
  const setLeaveRefresh = useRefreshStore(state => state.setLeaveRefresh);
  const route = useRoute<any>();
  const empInfo = useEmpStore(state => state.empInfo);
  const params = route.params;
  const kind = params?.kind ?? (
    params?.RQ_TYPE === 'RC' || params?.CONFIRM_JOB_NO || String(params?.JOB_NO ?? '').includes('RC')
      ? 'confirmed' : 'planned'
  );
  // 현황은 source를 전달하고, 결재 현황은 OVT와 같이 문서 행을 그대로 전달한다.
  const source = useMemo(() => params?.source ?? {
    plan: params ?? {},
    viewer: { companyCode: String(empInfo?.COMPANY_CODE ?? ''), employeeId: String(empInfo?.EMP_ID ?? '') },
  }, [params, empInfo?.COMPANY_CODE, empInfo?.EMP_ID]);
  const [dt, setDt] = useState<Record<string, any>>();
  const [refusalReason, setRefusalReason] = useState('');
  const [isVisibleModal, setIsVisibleModal] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [ready, setReady] = useState(false);
  const requestId = useRef(0);
  const submitPending = useRef(false);
  const mount = useCallback(async () => {
    const version = ++requestId.current;
    setLoading(true);
    setReady(false);
    try {
      const queryDate = source.plan.ND_DATE || source.plan.RQ_DATE;
      if (!queryDate) throw new Error(trMsg('MOBILE_000719', '보상근무 일자와 시작일시를 확인하세요.'));
      const query = {
        ...scope(source.viewer), S_COMPANY_CODE: source.plan.COMPANY_CODE || source.viewer.companyCode,
        S_EMP_ID: source.plan.RQ_EMP_ID || source.plan.EMP_ID || source.viewer.employeeId, S_EMP_FLAG: 'Y',
        DATE_GUBUN: source.plan.ND_DATE ? 'OT_DATE' : 'REQ_DATE',
        S_ADD_DATE_FROM: String(queryDate).replace(/\D/g, '').slice(0, 8),
        S_ADD_DATE_TO: String(queryDate).replace(/\D/g, '').slice(0, 8), S_LINE_STATUS: '',
      };
      // 보상 getDetailM이 확인되지 않아 목록에서 조회한다. 확정 목록은 확정 상세에서만 필요하다.
      let confirmation;
      if (kind === 'confirmed') {
        const confirmations = await Action.getList('confirmed', query);
        const confirmationJobNo = source.confirmation?.CONFIRM_JOB_NO || source.plan.CONFIRM_JOB_NO;
        confirmation = confirmations.find((row: any) => confirmationJobNo
          ? String(row.CONFIRM_JOB_NO) === String(confirmationJobNo)
          : String(row.CONFIRM_JOB_NO) === String(source.plan.JOB_NO) || String(row.JOB_NO) === String(source.plan.JOB_NO));
        if (!confirmation) throw new Error(trMsg('MOBILE_000710', '시간외 보상 신청을 찾을 수 없습니다.'));
        confirmation = { ...confirmation, ND_TYPE: 'T' };
      }
      // 결재 현황의 RQ_DATE는 확정 신청일일 수 있어, 예정은 확정 행의 실제 근무일로 조회한다.
      const plans = await Action.getList('planned', confirmation?.ND_DATE ? {
        ...query, DATE_GUBUN: 'OT_DATE', S_ADD_DATE_FROM: confirmation.ND_DATE, S_ADD_DATE_TO: confirmation.ND_DATE,
      } : query);
      const planJobNo = confirmation?.JOB_NO || source.plan.JOB_NO;
      const planRow = plans.find((row: any) => String(row.JOB_NO) === String(planJobNo))
        ?? (confirmation?.CONFIRM_JOB_NO ? { ...confirmation, AP_STATUS: '', AP_STATUS_NAME: '' } : undefined);
      if (!planRow) throw new Error(trMsg('MOBILE_000710', '시간외 보상 신청을 찾을 수 없습니다.'));
      // get 목록에는 ND_TYPE이 없지만 GApproval의 근태 확인에는 필수다.
      const plan = { ...planRow, ND_TYPE: 'T' };
      if (confirmation) {
        confirmation = {
          ...confirmation,
          XX_CHECK: confirmation.XX_CHECK ?? plan.XX_CHECK,
          REMARKS: confirmation.REMARKS ?? plan.REMARKS,
          HOLI_GUBUN: confirmation.HOLI_GUBUN ?? plan.HOLI_GUBUN,
        };
      }
      const raw = kind === 'confirmed' ? confirmation : plan;
      const line = await Action.getApproval33(kind, raw);
      const displayLine = (await COMAction.getApprLine({
        COMPANY_CODE: raw.COMPANY_CODE, JOB_NO: kind === 'confirmed' ? raw.CONFIRM_JOB_NO : raw.JOB_NO,
        APPROVAL_NO: kind === 'confirmed' ? raw.CONFIRM_APPROVAL_NO : raw.APPROVAL_NO,
      })) ?? [];
      const result: Record<string, any> = {
        source: { plan, confirmation, viewer: source.viewer }, planId: String(plan.JOB_NO), confirmationId: confirmation?.CONFIRM_JOB_NO,
        planStatus: plan.AP_STATUS, planStatusName: plan.AP_STATUS_NAME,
        confirmationStatus: confirmation?.AP_STATUS, confirmationStatusName: confirmation?.AP_STATUS_NAME,
        plan: {
          start: date(plan.ND_DATE, plan.START_TIME), end: date(plan.CLOSING_DATE, plan.CLOSING_TIME),
          reason: String(plan.REASON ?? ''),
        },
        actualStart: date(confirmation?.WA_START_DATE || plan.ND_DATE, confirmation?.WA_START_TIME),
        actualEnd: date(confirmation?.WA_END_DATE || plan.CLOSING_DATE, confirmation?.WA_END_TIME),
        confirmedStart: date(confirmation?.CONFIRM_NDS_DATE, confirmation?.CONFIRM_NDS_TIME),
        confirmedEnd: date(confirmation?.CONFIRM_NDE_DATE, confirmation?.CONFIRM_NDE_TIME),
        suggestedStart: date(confirmation?.APPLY_START_DATE, confirmation?.APPLY_START_TIME || confirmation?.START_TIME),
        suggestedEnd: date(confirmation?.APPLY_END_DATE, confirmation?.APPLY_END_TIME || confirmation?.CLOSING_TIME),
        changeReason: String(confirmation?.RC_CHANGE_REASON ?? ''), approvalLine: line,
        approvalDisplayLine: [...displayLine].sort((a, b) => Number(a.LINE_ID) - Number(b.LINE_ID)),
      };
      if (kind === 'planned') {
        const payload = { ...plan, ...scope(source.viewer), ND_TYPE: 'T' };
        const calendar = await Action.calTime('planned', payload);
        const hours = await Action.accrueTime({ ...payload, RC_WEEK: calendar.RC_WEEK, RC_MONTH: calendar.RC_MONTH });
        result.hours = { week: num(hours.RC_WEEK_HOUR), month: num(hours.RC_MONTH_HOUR) };
      } else if (raw.CONFIRM_JOB_NO) {
        // 상신된 확정은 웹 상세와 동일하게 저장된 시간을 사용한다. 목록에는 ON_TIME이 없다.
        const requested = num(raw.RC_HOUR), weekTotal = num(raw.RC_WEEK_HOUR), monthTotal = num(raw.RC_MONTH_HOUR);
        if (requested == null || weekTotal == null || monthTotal == null) throw new Error(trMsg('MOBILE_000712', '계산된 보상시간을 확인할 수 없습니다.'));
        result.hours = { requested, weekTotal, monthTotal, week: weekTotal - requested, month: monthTotal - requested };
      } else {
        const payload = confirmationPayload({
          source: result.source, changeTime: raw.CHANGE_CHECK === 'Y', changeReason: result.changeReason,
          start: result.confirmedStart ?? result.suggestedStart ?? result.actualStart ?? result.plan.start,
          end: result.confirmedEnd ?? result.suggestedEnd ?? result.actualEnd ?? result.plan.end,
        });
        const accumulated = await Action.weekTime(payload);
        const schedule = await Action.getOnTime(payload);
        payload.ON_TIME = schedule.ON_TIME;
        payload.WORK_CODE = schedule.WORK_CODE ?? payload.WORK_CODE;
        if (!payload.ON_TIME || !payload.WORK_CODE) throw new Error(trMsg('MOBILE_000712', '계산된 보상시간을 확인할 수 없습니다.'));
        const calculated = await Action.calTime('confirmed', payload);
        const week = num(accumulated.RC_WEEK_HOUR), month = num(accumulated.RC_MONTH_HOUR), requested = num(calculated.OVER_TIME);
        if (week == null || month == null || requested == null) throw new Error(trMsg('MOBILE_000712', '계산된 보상시간을 확인할 수 없습니다.'));
        result.hours = { week, month, requested, weekTotal: week + requested, monthTotal: month + requested };
      }
      if (version !== requestId.current) return;
      setDt(result);
      setReady(true);
    } catch (error) {
      if (version === requestId.current && error instanceof Error) Util.toastMsg(error.message, 'error');
    } finally {
      if (version === requestId.current) setLoading(false);
    }
  }, [source, kind]);

  useEffect(() => {
    void mount();
    return () => { requestId.current += 1; };
  }, [mount]);

  const executeAction = async (task: () => Promise<{ TYPE: number } | undefined>) => {
    if (submitPending.current) return;
    submitPending.current = true;
    setLoading(true);
    try {
      const result = await task();
      if (result?.TYPE !== 1) return;
      setLeaveRefresh(true);
      setConfirming(true);
      setTimeout(() => {
        setIsVisibleModal(false);
        setRefusalReason('');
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

  const handleRecall = () => {
    if (!dt) return;
    const payload = {
      ...scope(dt.source.viewer), JOB_NO: dt.planId, CONFIRM_JOB_NO: dt.confirmationId,
    };
    void executeAction(() => Action.recall(kind, payload));
  };
  const handleDelete = () => {
    if (!dt) return;
    const payload = {
      ...(kind === 'confirmed' ? dt.source.confirmation : dt.source.plan), ...scope(dt.source.viewer),
    };
    void executeAction(() => Action.deleteMobile(kind, payload));
  };
  const handleReApprove = () => {
    if (!dt) return;
    const payload = {
      ...(kind === 'confirmed' ? dt.source.confirmation : dt.source.plan), ...scope(dt.source.viewer),
      ...(kind === 'confirmed' ? {
        ...confirmationPayload({
          source: dt.source, changeTime: dt.source.confirmation.CHANGE_CHECK === 'Y',
          start: dt.confirmedStart ?? dt.suggestedStart ?? dt.actualStart ?? dt.plan.start,
          end: dt.confirmedEnd ?? dt.suggestedEnd ?? dt.actualEnd ?? dt.plan.end,
          changeReason: dt.changeReason ?? '',
        }),
        APPLY_HOUR_W: dt.hours.requested, APPLY_HOUR_M: dt.hours.requested,
        APPLY_WEEK_HOUR: dt.hours.weekTotal, APPLY_MONTH_HOUR: dt.hours.monthTotal,
      } : {}),
    };
    void executeAction(() => Action.saveApproval(kind, payload, dt.approvalLine));
  };
  const handleCancelSchedule = () => {
    if (!dt) return;
    const payload = { ...dt.source.plan, ...scope(dt.source.viewer) };
    void executeAction(() => Action.cancelSchedule(payload));
  };
  const handleRecallForApprover = () => {
    if (!dt) return;
    const payload = {
      ...(kind === 'confirmed' ? dt.source.confirmation : dt.source.plan), ...scope(dt.source.viewer),
    };
    void executeAction(() => Action.recallForApprover(kind, [payload]));
  };
  const handleApproveForApprover = () => {
    if (!dt) return;
    const payload = {
      ...(kind === 'confirmed' ? dt.source.confirmation : dt.source.plan), ...scope(dt.source.viewer),
    };
    void executeAction(() => Action.approveForApprover(kind, [payload]));
  };
  const handleRefusalForApprover = () => {
    if (!refusalReason.trim()) {
      Util.toastMsg(trMsg('MOBILE_000012', '반려사유를 입력하세요.'), 'info');
      return;
    }
    if (!dt) return;
    const payload = {
      ...(kind === 'confirmed' ? dt.source.confirmation : dt.source.plan), ...scope(dt.source.viewer),
      CANCEL_REMARKS: refusalReason,
    };
    void executeAction(() => Action.refusalForApprover(kind, [payload]));
  };
  const handleCloseRefusalModal = () => {
    setIsVisibleModal(false);
    setRefusalReason('');
  };
  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await mount();
    } finally {
      setRefreshing(false);
    }
  };

  const { isNextApprover, canRecallForApprover } = getApproverActions(
    dt?.approvalDisplayLine, source.viewer.employeeId,
  );
  const applicantId = dt?.confirmationId ? dt.source.confirmation.EMP_ID : dt?.source.plan.EMP_ID;
  const approvalStatus = dt?.confirmationId ? dt.confirmationStatus : dt?.planStatus;
  const isApplicant = applicantId === source.viewer.employeeId;
  const showStats = empInfo?.OT_TOT_TIME_DISP_YN === 'Y'
    || Boolean(applicantId && empInfo?.EMP_ID && applicantId !== empInfo.EMP_ID);

  const planSDateTime = Util.convertDateTime(dt?.source.plan.ND_DATE, dt?.source.plan.START_TIME);
  const holidayFlag = dt?.source.confirmation?.HOLI_GUBUN ?? dt?.source.plan.HOLI_GUBUN;
  const planEDateTime = Util.convertDateTime(dt?.source.plan.CLOSING_DATE, dt?.source.plan.CLOSING_TIME);
  const confirmSDateTime = Util.convertDateTime(dt?.source.confirmation?.CONFIRM_NDS_DATE, dt?.source.confirmation?.CONFIRM_NDS_TIME);
  const confirmEDateTime = Util.convertDateTime(dt?.source.confirmation?.CONFIRM_NDE_DATE, dt?.source.confirmation?.CONFIRM_NDE_TIME);

  return (
    <SafeAreaView edges={['bottom']} style={LVStyles.safeAreaView}>
      <View style={{ flex: 1 }}>
        <ScrollView
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
        >
          <View style={styles.container}>
            <LVFormOfContents title={trMsg('MOBILE_000562', '신청자정보')}>
              <>
                {!Util.isEmpty(dt) && (
                  <LVApplicantInfo
                    imageUrl={dt?.source.plan.PICTURE_PATH}
                    info={
                      !Util.isEmpty(dt?.source.plan.DEPT_NAME)
                        ? `[${dt?.source.plan.DEPT_NAME}] ${dt?.source.plan.EMP_NAME}`
                        : `[${dt?.source.plan.RQ_DEPT_NAME}] ${dt?.source.plan.RQ_EMP_NAME}`
                    }
                  />
                )}
              </>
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
            {!Util.isEmpty(dt?.confirmationId) && (
              <LVFormOfContents title={trMsg('MOBILE_000480', '확정번호')}>
                <View style={[LVStyles.row, { flex: 1 }]}>
                  <Text style={{ fontWeight: '500' }}>
                    {dt?.confirmationId}
                  </Text>
                  <LVChip
                    category='apprStatus'
                    title={dt?.confirmationStatusName}
                    code={dt?.confirmationStatus}
                  />
                </View>
              </LVFormOfContents>
            )}
            {!Util.isEmpty(dt?.confirmationId) && (
              <LVFormOfContents title={trMsg('MOBILE_000481', '확정시간')}>
                <View>
                  <View>
                    <Text style={{ fontWeight: '700' }}>
                      {confirmSDateTime} ~ {confirmEDateTime}
                    </Text>
                  </View>
                  <View style={styles.totalTimeView}>
                    <Text style={styles.totalTimeText}>
                      {dt?.source.confirmation?.RC_HOUR
                        ? trMsg('MOBILE_000001', '총 {value1} 시간', {
                            value1: dt?.source.confirmation?.RC_HOUR,
                          })
                        : `-`}
                    </Text>
                    {!Util.isEmpty(dt?.changeReason) && (
                      <View style={LVStyles.row}>
                        <View style={styles.changeReasonView}>
                          <Text style={styles.changeResonText}>
                            {trMsg('MOBILE_000334', '수정됨')}
                          </Text>
                        </View>
                        <View style={{ width: 8 }} />
                        <Text>{dt?.changeReason}</Text>
                      </View>
                    )}
                  </View>
                </View>
              </LVFormOfContents>
            )}
            <LVFormOfContents title={trMsg('MOBILE_000009', '종류')}>
              <LVChip
                category='type'
                content={trMsg('MOBILE_000689', '시간외 보상')}
                chipStyle={styles.typeChip}
                textStyle={{ color: '#FF9E3C' }}
              />
            </LVFormOfContents>
            {kind === 'planned' ? (
              <View style={{ marginVertical: 12 }}>
                <LVCheckBox
                  label={trMsg('MOBILE_000691', '조출포함')}
                  value={dt?.source.plan.XX_CHECK === 'Y'}
                  disabled
                />
              </View>
            ) : (
              <LVFormOfContents title={trMsg('MOBILE_000722', '평일/휴일')}>
                <Text style={{ fontWeight: '700' }}>
                  {holidayFlag === 'Y' ? trMsg('MOBILE_000645', '휴일')
                    : holidayFlag === 'N' ? trMsg('MOBILE_000723', '평일') : '-'}
                </Text>
              </LVFormOfContents>
            )}
            {showStats && (
              <>
                <LVFormOfContents title={trMsg('MOBILE_000052', '주누적')}>
                  <Text style={{ fontWeight: '700' }}>
                    {dt?.source.confirmation?.RC_WEEK_HOUR
                      ? trMsg('MOBILE_000001', '총 {value1} 시간', {
                          value1: dt?.source.confirmation?.RC_WEEK_HOUR || 0,
                        })
                      : trMsg('MOBILE_000001', '총 {value1} 시간', {
                          value1: dt?.hours.week || 0,
                        })}
                  </Text>
                </LVFormOfContents>
                <LVFormOfContents title={trMsg('MOBILE_000046', '월누적')}>
                  <Text style={{ fontWeight: '700' }}>
                    {dt?.source.confirmation?.RC_MONTH_HOUR
                      ? trMsg('MOBILE_000001', '총 {value1} 시간', {
                          value1: dt?.source.confirmation?.RC_MONTH_HOUR || 0,
                        })
                      : trMsg('MOBILE_000001', '총 {value1} 시간', {
                          value1: dt?.hours.month || 0,
                        })}
                  </Text>
                </LVFormOfContents>
              </>
            )}
            <LVFormOfContents title={trMsg('MOBILE_000556', '내용')}>
              <Text style={{ fontWeight: '700' }}>{dt?.plan.reason}</Text>
            </LVFormOfContents>
            {kind === 'planned' && (
              <LVFormOfContents title={trMsg('MOBILE_000566', '비고')}>
                <Text style={{ fontWeight: '700' }}>{dt?.source.plan.REMARKS || '-'}</Text>
              </LVFormOfContents>
            )}
            <LVFormOfContents title={trMsg('MOBILE_000550', '결재선')}>
              <View style={LVStyles.row}>
                {!Util.isEmpty(dt?.approvalDisplayLine) ? (
                  <View style={styles.apprLineView}>
                    <LVApprLine
                      data={dt?.approvalDisplayLine}
                      mainColor='#ABBACD'
                    />
                  </View>
                ) : (
                  <></>
                )}
              </View>
            </LVFormOfContents>
                    </View>
        </ScrollView>
        {ready && applicantId && approvalStatus !== 'A' && isApplicant && (
          <View style={LVStyles.bottomButtonView}>
            {approvalStatus === 'S' && <LVButton
              title={trMsg('MOBILE_000555', '회수')}
              onPress={handleRecall}
              disabled={confirming}
              buttonStyle={LVStyles.whiteBgButton}
              textStyle={LVStyles.whiteBgButtonText}
            />}
            {approvalStatus === 'W' && <LVButton
              title={trMsg('MOBILE_000557', '삭제')}
              onPress={handleDelete}
              disabled={confirming}
              buttonStyle={LVStyles.grayBgButton}
            />}
            {approvalStatus === 'W' && <LVButton
              title={trMsg('MOBILE_000558', '상신')}
              onPress={handleReApprove}
              disabled={confirming}
              buttonStyle={LVStyles.defaultButton}
            />}
          </View>
        )}
        {ready && applicantId && isApplicant && !dt?.confirmationId && dt?.planStatus === 'A' && (
          <View style={LVStyles.bottomButtonView}>
            <LVButton
              title={trMsg('MOBILE_000374', '예정취소')}
              onPress={() => {
                Alert.alert(
                  trMsg('MOBILE_000138', '주의'),
                  trMsg('MOBILE_000362', '연장예정 취소 후, 해당일자는 재신청 불가합니다.\n취소하시겠습니까?'),
                  [
                    { text: trMsg('MOBILE_000005', '아니오') },
                    { text: trMsg('MOBILE_000006', '예'), onPress: handleCancelSchedule },
                  ],
                );
              }}
              disabled={confirming}
              buttonStyle={LVStyles.defaultButton}
            />
          </View>
        )}
        {ready && applicantId && approvalStatus !== 'A' && !isApplicant && (isNextApprover || canRecallForApprover) && (
          <View style={LVStyles.bottomButtonView}>
            {canRecallForApprover && <LVButton
              title={trMsg('MOBILE_000555', '회수')}
              onPress={handleRecallForApprover}
              disabled={confirming}
              buttonStyle={LVStyles.whiteBgButton}
              textStyle={LVStyles.whiteBgButtonText}
            />}
            {isNextApprover && <LVButton
              title={trMsg('MOBILE_000551', '반려')}
              onPress={() => setIsVisibleModal(true)}
              disabled={confirming}
              buttonStyle={LVStyles.grayBgButton}
            />}
            {isNextApprover && <LVButton
              title={trMsg('MOBILE_000561', '결재')}
              onPress={handleApproveForApprover}
              disabled={confirming}
              buttonStyle={LVStyles.defaultButton}
            />}
          </View>
        )}
      </View>
      {isVisibleModal && <LVModal
        title={trMsg('MOBILE_000551', '반려')}
        onVisible={handleCloseRefusalModal}
        onOk={handleRefusalForApprover}
        contents={<ContentsOfRefusal
          refusalReason={refusalReason}
          setRefusalReason={setRefusalReason}
        />}
      />}
      {loading && <LVLoadingIndicator />}
      {confirming && <LVConfirmIndicator />}
    </SafeAreaView>
  );
};
export default ROV010301;

const ContentsOfRefusal = ({ refusalReason, setRefusalReason }: {
  refusalReason: string;
  setRefusalReason: (value: string) => void;
}) => {
  useLanguageVersion();
  return (
    <View>
      <Input
        placeholder={trMsg('MOBILE_000011', '반려내용을 입력하세요')}
        value={refusalReason}
        onChangeText={(p) => {
          setRefusalReason(p);
        }}
        size='large'
        style={{ backgroundColor: '#FFF' }}
        textStyle={styles.multilineInput}
        multiline={true}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 16,
    borderBottomWidth: 1,
    borderTopWidth: 1,
    borderColor: '#D5DCE5',
  },
  dateTimeText: {
    fontWeight: '700',
    color: '#ABBACD',
  },
  totalTimeView: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
  },
  totalTimeText: {
    fontWeight: '700',
    color: '#FF9E3C',
  },
  changeReasonView: {
    marginLeft: 16,
    borderColor: '#ABBACD',
    borderWidth: 1,
    borderRadius: 4,
    padding: 6,
    paddingHorizontal: 12,
  },
  changeResonText: {
    color: '#ABBACD',
    fontSize: 12,
    fontWeight: '600',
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
  apprLineView: {
    ...LVStyles.row,
    justifyContent: 'flex-start',
    flexWrap: 'wrap',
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
