import { trMsg, useLanguageVersion } from '@/src/i18n';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { useEmpStore } from '@/src/stores/empStore';
import { useRefreshStore } from '@/src/stores/refreshStore';
import * as icon from '@/src/assets/images';
import {
  LVButton,
  LVCard,
  LVChip,
  LVFilter,
  LVFilterBottomSheet,
  LVLoadingIndicator,
  LVMovingDateOfArrow,
  LVNoData,
  LVStyles,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  Text,
} from '@/src/components';
import { Util } from '@/src/lib';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import dayjs from 'dayjs';
import { SlidersHorizontal } from 'lucide-react-native';
import * as Action from './Action';

const ROV010101 = () => {
  useLanguageVersion();
  const movingScreen = useNavigation<any>();
  const empInfo = useEmpStore(state => state.empInfo);
  const showStats = empInfo?.OT_TOT_TIME_DISP_YN === 'Y';
  const { leaveRefresh, setLeaveRefresh } = useRefreshStore();
  const applicant = useMemo(() => ({
    companyCode: empInfo.COMPANY_CODE ?? '', employeeId: empInfo.EMP_ID ?? '',
    name: empInfo.EMP_NAME_LC ?? empInfo.EMP_NAME ?? '',
  }), [empInfo]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedDate, setSelectedDate] = useState(dayjs());
  const [stats, setStats] = useState<{ TOTAL_HOURS?: number }>({});
  const [list, setList] = useState<Record<string, any>[]>([]);
  const [selectedApprType, setSelectedApprType] = useState('ALL');
  const [fromDate, setFromDate] = useState(() => dayjs().startOf('month').toDate());
  const [toDate, setToDate] = useState(() => dayjs().endOf('month').toDate());

  const bottomSheetRef = useRef<BottomSheetModal>(null);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const requestId = useRef(0);
  const searchRange = useRef({ from: fromDate, to: toDate });
  const reloadRef = useRef<() => Promise<void>>(async () => {});

  const apprFilter = [allFilter, ...restFilter];
  const filteredList = useMemo(() => list.filter(row =>
    selectedApprType === 'ALL' || (selectedApprType === 'NC') === !!row.confirmationId,
  ), [list, selectedApprType]);

  const onPressFilter = () => {
    if (isFilterOpen) bottomSheetRef.current?.dismiss();
    else bottomSheetRef.current?.present();
  };

  // 보상 getListM/getInfoM이 확인되지 않아 예정·확정 목록을 결합해 목록과 합계를 표시한다.
  const getList = useCallback(async (from: Date, to: Date) => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    try {
      const payload = {
        S_COMPANY_CODE: applicant.companyCode, SS_COMPANY_CODE: applicant.companyCode,
        SS_EMP_ID: applicant.employeeId, SS_USER_ROLE: 'U', S_EMP_ID: applicant.employeeId, S_EMP_FLAG: 'Y',
        DATE_GUBUN: 'OT_DATE', S_ADD_DATE_FROM: dayjs(from).format('YYYYMMDD'), S_ADD_DATE_TO: dayjs(to).format('YYYYMMDD'), S_LINE_STATUS: '',
      };
      const [plans, confirmations] = await Promise.all([Action.getList('planned', payload), Action.getList('confirmed', payload)]);
      const planMap = new Map<string, any>(plans.map((plan: any) => [String(plan.JOB_NO), plan]));
      const confirmationMap = new Map<string, any>(confirmations.map((row: any) => [String(row.JOB_NO), row]));
      // 확정 검색기간에 예정이 포함되지 않으면 예정 상태는 미확인으로 둔다.
      for (const row of confirmations) {
        if (!planMap.has(String(row.JOB_NO)) && row.CONFIRM_JOB_NO) planMap.set(String(row.JOB_NO), { ...row, AP_STATUS: '', AP_STATUS_NAME: '' });
      }
      const res = [...planMap.values()].map(plan => {
        const confirmation = confirmationMap.get(String(plan.JOB_NO));
        return {
          planId: String(plan.JOB_NO), confirmationId: confirmation?.CONFIRM_JOB_NO,
          source: { plan, confirmation, viewer: applicant },
          planStatus: plan.AP_STATUS, planStatusName: plan.AP_STATUS_NAME ?? '',
          confirmationStatus: confirmation?.AP_STATUS, confirmationStatusName: confirmation?.AP_STATUS_NAME,
          canConfirm: String(plan.EMP_ID) === applicant.employeeId && plan.AP_STATUS === 'A' && !!confirmation && !confirmation.CONFIRM_JOB_NO,
        };
      });
      const completed = res.filter(row => row.confirmationId && row.confirmationStatus === 'A');
      const hours = completed.map(row => num(row.source.confirmation.RC_HOUR));
      const total = hours.some(value => value == null) ? undefined : hours.reduce<number>((sum, value) => sum + value!, 0);
      if (currentRequest !== requestId.current) return;
      setList(res);
      setStats({ TOTAL_HOURS: total });
    } catch (error) {
      if (currentRequest !== requestId.current) return;
      setList([]);
      setStats({});
      if (error instanceof Error) Util.toastMsg(error.message, 'error');
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [applicant]);

  const mount = useCallback(async () => {
    const dateS = selectedDate.startOf('month').toDate();
    const dateE = selectedDate.endOf('month').toDate();
    setFromDate(dateS);
    setToDate(dateE);
    searchRange.current = { from: dateS, to: dateE };
    await getList(dateS, dateE);
  }, [getList, selectedDate]);

  reloadRef.current = () => getList(searchRange.current.from, searchRange.current.to);

  useEffect(() => {
    void mount();
    return () => { requestId.current += 1; };
  }, [mount]);

  useFocusEffect(useCallback(() => {
    if (leaveRefresh) {
      void reloadRef.current();
      setLeaveRefresh(false);
    }
  }, [leaveRefresh, setLeaveRefresh]));

  useFocusEffect(useCallback(() => {
    return () => { bottomSheetRef.current?.dismiss(); };
  }, []));

  const handelResearch = async () => {
    if (fromDate > toDate) {
      Util.toastMsg(trMsg('MOBILE_000684', '조회 기간을 확인하세요.'), 'info');
      return;
    }
    searchRange.current = { from: fromDate, to: toDate };
    bottomSheetRef.current?.dismiss();
    await getList(fromDate, toDate);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await reloadRef.current();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <SafeAreaView edges={['bottom']} style={LVStyles.safeAreaView}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
      >
        <View style={LVStyles.header}>
          <Text style={LVStyles.headerText}>
            {applicant.name}{trMsg('MOBILE_000685', '님 시간외 보상 현황입니다.')}
          </Text>
          <LVMovingDateOfArrow
            selectedDate={selectedDate}
            setSelectedDate={setSelectedDate}
            gap='month'
            content={trMsg('MOBILE_000072', '{value1}년 {value2}월', {
              value1: selectedDate.format('YYYY'),
              value2: selectedDate.format('MM'),
            })}
          />
          {showStats && <LayoutOfStats stats={stats} />}
          <LVButton
            title={trMsg('MOBILE_000687', '시간외 보상 예정 신청하기')}
            onPress={() => movingScreen.navigate('ROV010201')}
            rightImg={icon.ico_open}
            buttonStyle={{ marginTop: 24, borderRadius: 28 }}
          />
          <LVFilter
            apprFilter={apprFilter}
            selectedApprType={selectedApprType}
            setSelectedApprType={setSelectedApprType}
            filteredList={filteredList}
          />
        </View>
        <View style={LVStyles.body}>
          {filteredList.length ? (
            <View>
              {filteredList.map(elem => (
                <LVCard
                  key={`${elem.planId}:${elem.confirmationId ?? ''}`}
                  category='docuPreview'
                  onPress={() => movingScreen.navigate('ROV010301', {
                    source: elem.source, kind: elem.confirmationId ? 'confirmed' : 'planned',
                  })}
                  contents={<DocuPreviewContent
                    elem={elem}
                    onConfReq={() => {
                      if (elem.canConfirm) movingScreen.navigate('ROV010202', { source: elem.source });
                      else Util.toastMsg(trMsg('MOBILE_000373', '예정 결재가 완료되어야 신청가능합니다.'), 'info');
                    }}
                  />}
                />
              ))}
            </View>
          ) : <LVNoData />}
        </View>
      </ScrollView>
      <View style={LVStyles.filterIconButtonView}>
        <TouchableOpacity
          accessibilityRole='button'
          accessibilityLabel={trMsg('MOBILE_000688', '기간 검색')}
          style={LVStyles.filterIconButton}
          onPress={onPressFilter}
        >
          <SlidersHorizontal size={24} color='#FFF' />
        </TouchableOpacity>
      </View>
      <LVFilterBottomSheet
        ref={bottomSheetRef}
        onSearch={handelResearch}
        fromDate={fromDate}
        setFromDate={setFromDate}
        toDate={toDate}
        setToDate={setToDate}
        onChange={(index = -1) => setIsFilterOpen(index !== -1)}
      />
      {loading && <LVLoadingIndicator />}
    </SafeAreaView>
  );
};
export default ROV010101;

const LayoutOfStats = (props: { stats: { TOTAL_HOURS?: number } }) => {
  useLanguageVersion();
  const { stats } = props;
  return (
    <View style={{ marginTop: 16, gap: 8 }}>
      <View style={styles.card}>
        <Text style={styles.cardText}>
          {trMsg('MOBILE_000686', '총 보상 ')}
        </Text>
        <Text style={styles.cardValueText}>
          {!Util.isEmpty(stats?.TOTAL_HOURS)
            ? Math.floor(stats?.TOTAL_HOURS ?? 0)
            : `0`}
        </Text>
        <Text style={styles.cardText}>{trMsg('MOBILE_000554', '시간')}</Text>
      </View>
    </View>
  );
};

const DocuPreviewContent = ({ elem, onConfReq }: { elem: Record<string, any>; onConfReq: () => void }) => {
  useLanguageVersion();
  const jobNo = elem.planId, confrimJobNo = elem.confirmationId;
  const isConfirm = !!elem.confirmationId;
  const planColor = isConfirm ? '#ABBACD' : '#373747';
  const confirmColor = isConfirm ? '#373747' : '#ABBACD';
  const planSDateTime = Util.convertDateTime(elem.source.plan.ND_DATE, elem.source.plan.START_TIME);
  const planEDateTime = Util.convertDateTime('', elem.source.plan.CLOSING_TIME);
  const confirmSDateTime = Util.convertDateTime(elem.source.confirmation?.CONFIRM_NDS_DATE, elem.source.confirmation?.CONFIRM_NDS_TIME);
  const confirmEDateTime = Util.convertDateTime('', elem.source.confirmation?.CONFIRM_NDE_TIME);
  return (
    <View style={{ flex: 1, gap: 8 }}>
      <View style={LVStyles.row}>
        <Text style={styles.labelText}>{trMsg('MOBILE_000689', '시간외 보상')}</Text>
        <Text style={styles.labelText}>
          {jobNo} {isConfirm ? '/ ' + confrimJobNo : ''}
        </Text>
      </View>
      <View style={{ ...LVStyles.row, justifyContent: 'flex-start' }}>
        {/* @@ 예/확정 APPR_STATUS 따로 받는 방식으로 수정 */}
        <LVChip
          category='apprStatus'
          title={trMsg('MOBILE_000372', '예정 {value1}', {
            value1: elem.planStatusName,
          })}
          code={elem.planStatus}
        />
        <Text style={[styles.dateTimeText, { color: planColor }]}>
          {planSDateTime} ~ {planEDateTime}
        </Text>
      </View>
      {isConfirm ? (
        <View style={{ ...LVStyles.row, justifyContent: 'flex-start' }}>
          <LVChip
            category='apprStatus'
            title={trMsg('MOBILE_000479', '확정 {value1}', {
              value1: elem.confirmationStatusName,
            })}
            code={elem.confirmationStatus}
          />
          <Text style={[styles.dateTimeText, { color: confirmColor }]}>
            {confirmSDateTime} ~ {confirmEDateTime}
          </Text>
        </View>
      ) : (
        <LVButton
          title={trMsg('MOBILE_000483', '확정신청')}
          onPress={onConfReq}
          buttonStyle={styles.confReqButton}
          textStyle={styles.confReqButtonText}
        />
      )}
    </View>
  );
};

const allFilter = {
  HQCODE: 'ALL',
  get HQNAME() {
    return trMsg('MOBILE_000560', '전체');
  },
};

const restFilter = [
  {
    HQCODE: 'ND',
    get HQNAME() {
      return trMsg('MOBILE_000582', '예정');
    },
  },
  {
    HQCODE: 'NC',
    get HQNAME() {
      return trMsg('MOBILE_000642', '확정');
    },
  },
];

const styles = StyleSheet.create({
  labelText: {
    fontWeight: '600',
    color: '#939DAA',
  },
  confReqButton: {
    borderColor: '#ABBACD',
    borderWidth: 1,
    padding: 9,
    borderRadius: 8,
    backgroundColor: '#FFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  confReqButtonText: {
    color: '#27A7FF',
    fontSize: 14,
  },
  card: {
    backgroundColor: '#FFF7EF',
    height: 60,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
  },
  cardText: {
    color: '#FF9E3C',
    marginBottom: 4,
    fontSize: 24,
  },
  cardValueText: {
    color: '#FF9E3C',
    marginBottom: 4,
    fontSize: 24,
    fontWeight: '700',
  },
  dateTimeText: {
    marginLeft: 8,
    fontWeight: '600',
  },
});

// 화면 표시 형식






const num = (value: unknown): number | undefined => {
  if (value == null || value === '') return undefined;
  const result = Number(value);
  return Number.isFinite(result) ? result : undefined;
};
