import { trMsg, useLanguageVersion } from '@/src/i18n';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { useEmpStore } from '@/src/stores/empStore';
import { useLoginStore } from '@/src/stores/loginStore';
import { useRefreshStore } from '@/src/stores/refreshStore';
import { useSessionStore } from '@/src/stores/sessionStore';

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
import { BottomSheetModal } from '@gorhom/bottom-sheet';
import {
  useFocusEffect,
  useIsFocused,
  useNavigation,
} from '@react-navigation/native';
import dayjs from 'dayjs';
import 'dayjs/locale/ko';
import { SlidersHorizontal } from 'lucide-react-native';
import * as Action from './Action';

const OVT010101 = () => {
  useLanguageVersion();
  const isFocused = useIsFocused();
  const movingScreen = useNavigation();
  const loginInfo = useLoginStore((state) => state.loginInfo);
  const setLoginInfo = useLoginStore((state) => state.setLoginInfo);
  const sessionInfo = useSessionStore((state) => state.sessionInfo);
  const setSessionInfo = useSessionStore((state) => state.setSessionInfo);
  const empInfo = useEmpStore((state) => state.empInfo);
  const setEmpInfo = useEmpStore((state) => state.setEmpInfo);
  const { leaveRefresh, setLeaveRefresh } = useRefreshStore();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedDate, setSelectedDate] = useState(dayjs(new Date()));
  const [stats, setStats] = useState({});
  const [showStats, setShowStats] = useState(false);
  const [list, setList] = useState([]);
  const [filteredList, setFilteredList] = useState([]);
  const [apprFilter, setApprFilter] = useState([]);
  const [selectedApprType, setSelectedApprType] = useState('ALL');
  const [fromDate, setFromDate] = useState<Date>(new Date());
  const [toDate, setToDate] = useState<Date>(new Date());

  const bottomSheetRef = useRef<BottomSheetModal>(null);
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  const onPressFilter = () => {
    if (isFilterOpen) {
      bottomSheetRef.current?.dismiss();
    } else {
      bottomSheetRef.current?.present();
    }
  };

  useEffect(() => {
    mount();
  }, [selectedDate]);

  useFocusEffect(
    React.useCallback(() => {
      if (leaveRefresh) {
        mount();
        setLeaveRefresh(false);
      }
    }, [leaveRefresh]),
  );

  useFocusEffect(
    React.useCallback(() => {
      return () => {
        bottomSheetRef.current?.dismiss();
      };
    }, []),
  );

  useEffect(() => {
    const res = list?.filter((e) => {
      if (selectedApprType === 'ALL') {
        return true;
      } else if (selectedApprType === 'ND') {
        return Util.isEmpty(e?.CONFIRM_JOB_NO);
      } else if (selectedApprType === 'NC') {
        return !Util.isEmpty(e?.CONFIRM_JOB_NO);
      }
    });
    setFilteredList(res);
  }, [selectedApprType]);

  const mount = async () => {
    setLoading(true);
    setApprFilter([allFilter, ...restFilter]);

    const dateS = selectedDate.startOf('month').toDate();
    const dateE = selectedDate.endOf('month').toDate();
    setFromDate(dateS);
    setToDate(dateE);

    const payload1 = {
      YEAR_MONTH: selectedDate.format('YYYYMM'),
    };
    const payload2 = {
      S_COMPANY_CODE: empInfo?.COMPANY_CODE,
      // S_DEPT_CODE: '',
      // S_EMP_NAME: '',
      // S_EMP_ID: '',
      S_EMP_FLAG: 'Y',
      DATE_GUBUN: 'OT_DATE',
      S_ADD_DATE_FROM: dayjs(dateS).format('YYYYMMDD'),
      S_ADD_DATE_TO: dayjs(dateE).format('YYYYMMDD'),
      S_LINE_STATUS: '',
      SS_EMP_ID: empInfo?.EMP_ID,
      SS_COMPANY_CODE: empInfo?.COMPANY_CODE,
      SS_USER_ROLE: 'U',
      // AUTH_PORGA: 'Y',
      // AUTH_PORAM: 'Y',
    };

    const payloadOtTotTimeDispYn = {};

    const resOtTotTimeDispYn = await Action.getOtTotTimeDispYn(
      payloadOtTotTimeDispYn,
    );
    setShowStats(resOtTotTimeDispYn?.OT_TOT_TIME_DISP_YN !== 'N');

    const res1 = await Action.getInfoM(payload1);
    setStats(res1);
    const res2 = await Action.getListM(payload2);
    setList(res2);
    setFilteredList(res2);
    setLoading(false);
  };

  const handelResearch = async () => {
    setLoading(true);
    const payload = {
      S_COMPANY_CODE: empInfo?.COMPANY_CODE,
      // S_DEPT_CODE: '',
      // S_EMP_NAME: '',
      // S_EMP_ID: '',
      S_EMP_FLAG: 'Y',
      DATE_GUBUN: 'OT_DATE',
      S_ADD_DATE_FROM: dayjs(fromDate).format('YYYYMMDD'),
      S_ADD_DATE_TO: dayjs(toDate).format('YYYYMMDD'),
      S_LINE_STATUS: '',
      SS_EMP_ID: empInfo?.EMP_ID,
      SS_COMPANY_CODE: empInfo?.COMPANY_CODE,
      SS_USER_ROLE: 'U',
      // AUTH_PORGA: 'Y',
      // AUTH_PORAM: 'Y',
    };

    const res = await Action.getListM(payload);
    setList(res);
    setFilteredList(res);
    setLoading(false);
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
      <ScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
      >
        <View style={LVStyles.header}>
          <Text style={LVStyles.headerText}>
            {empInfo?.EMP_NAME_LC}
            {trMsg('MOBILE_000239', '님 시간외 현황입니다.')}
          </Text>
          <LVMovingDateOfArrow
            selectedDate={selectedDate}
            setSelectedDate={setSelectedDate}
            gap='month'
            content={
              trMsg('MOBILE_000072', '{value1}년 {value2}월', {
                value1: selectedDate.format('YYYY'),
                value2: selectedDate.format('MM'),
              }) || '-'
            }
          />
          {showStats && <LayoutOfStats stats={stats} />}
          <LVButton
            title={trMsg('MOBILE_000041', '시간외 예정 신청하기')}
            onPress={() => {
              movingScreen.navigate('OVT010201');
            }}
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
          {!Util.isEmpty(filteredList) ? (
            <View>
              {filteredList?.map((e, i) => (
                <LVCard
                  category='docuPreview'
                  onPress={() => {
                    movingScreen.navigate('OVT010301', e);
                  }}
                  contents={
                    <DocuPreviewContent
                      elem={e}
                      key={i}
                      onConfReq={() => {
                        if (e?.AP_STATUS === 'A') {
                          movingScreen.navigate('OVT010202', e);
                        } else {
                          Util.toastMsg(
                            trMsg(
                              'MOBILE_000373',
                              '예정 결재가 완료되어야 신청가능합니다.',
                            ),
                            'info',
                          );
                        }
                      }}
                    />
                  }
                />
              ))}
            </View>
          ) : (
            <LVNoData />
          )}
        </View>
      </ScrollView>
      <View style={LVStyles.filterIconButtonView}>
        <TouchableOpacity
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
        onChange={(index) => setIsFilterOpen(index !== -1)}
      />
      {loading && <LVLoadingIndicator />}
    </SafeAreaView>
  );
};
export default OVT010101;

const LayoutOfStats = (props: any) => {
  useLanguageVersion();
  const { stats } = props;
  return (
    <View style={{ marginTop: 16, gap: 8 }}>
      <View style={styles.card}>
        <Text style={styles.cardText}>
          {trMsg('MOBILE_000458', `총 연장 `)}
        </Text>
        <Text style={styles.cardValueText}>
          {!Util.isEmpty(stats?.TOTAL_HOURS)
            ? Math.floor(stats?.TOTAL_HOURS)
            : `0`}
        </Text>
        <Text style={styles.cardText}>{trMsg('MOBILE_000554', '시간')}</Text>
      </View>
    </View>
  );
};

const DocuPreviewContent = (props: any) => {
  useLanguageVersion();
  const { elem, onConfReq } = props;

  const jobNo = elem?.JOB_NO;
  const confrimJobNo = elem?.CONFIRM_JOB_NO;
  const isConfirm = !!elem?.CONFIRM_JOB_NO; // 확정데이터 여부

  const planColor = isConfirm ? '#ABBACD' : '#373747';
  const confirmColor = isConfirm ? '#373747' : '#ABBACD';

  const ndType = elem?.ND_TYPE;
  const ndDate = elem?.ND_DATE; // 시작일자
  const startTime = elem?.START_TIME; // 시작시간
  const normalOffTime = elem?.NORMAL_OFF_TIME; // 정규퇴근시간
  const closingDate = elem?.CLOSING_DATE; // 종료일자
  const closingTime = elem?.CLOSING_TIME; // 종료일시

  const confirmNDSdate = elem?.CONFIRM_NDS_DATE;
  const confirmNDSTime = elem?.CONFIRM_NDS_TIME;
  const confrimNDEDate = elem?.CONFIRM_NDE_DATE;
  const confrimNDETime = elem?.CONFIRM_NDE_TIME;

  const planSDateTime = // @@ '연장'인 경우, 연장시작시간 가져오는 로직으로 수정 필요!!! (현재는 정규퇴근시간으로 보여줌.)
    ndType !== 'OT'
      ? Util.convertDateTime(ndDate, startTime)
      : ndDate !== closingDate && normalOffTime < closingTime
        ? Util.convertDateTime(closingDate, normalOffTime)
        : Util.convertDateTime(ndDate, normalOffTime);
  const planEDateTime = Util.convertDateTime('', closingTime);
  const confirmSDateTime =
    ndType !== 'OT'
      ? Util.convertDateTime(confirmNDSdate, confirmNDSTime)
      : confirmNDSdate !== confrimNDEDate && normalOffTime < confrimNDETime
        ? Util.convertDateTime(confrimNDEDate, normalOffTime)
        : Util.convertDateTime(confirmNDSdate, normalOffTime);
  const confirmEDateTime = Util.convertDateTime('', confrimNDETime);

  return (
    <View style={{ flex: 1, gap: 8 }}>
      <View style={LVStyles.row}>
        <Text style={styles.labelText}>{elem?.ND_TYPE_NM}</Text>
        <Text style={styles.labelText}>
          {jobNo} {isConfirm ? '/ ' + confrimJobNo : ''}
        </Text>
      </View>
      <View style={{ ...LVStyles.row, justifyContent: 'flex-start' }}>
        {/* @@ 예/확정 APPR_STATUS 따로 받는 방식으로 수정 */}
        <LVChip
          category='apprStatus'
          title={trMsg('MOBILE_000372', '예정 {value1}', {
            value1: elem?.AP_STATUS_NAME,
          })}
          code={elem?.AP_STATUS}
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
              value1: elem?.CONFIRM_P_STATUS_NAME,
            })}
            code={elem?.CONFIRM_P_STATUS}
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

let restFilter = [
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
