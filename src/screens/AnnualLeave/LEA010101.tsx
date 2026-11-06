import { trMsg, useLanguageVersion, getLanguage } from '@/src/i18n';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, TouchableOpacity, View } from 'react-native';

import { useEmpStore } from '@/src/stores/empStore';
import { useLoginStore } from '@/src/stores/loginStore';
import { useRefreshStore } from '@/src/stores/refreshStore';
import { useSessionStore } from '@/src/stores/sessionStore';

import * as icon from '@/src/assets/images';
import {
  LVButton,
  LVCard,
  LVChip,
  LVColors,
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

const LEA010101 = () => {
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
      } else {
        return selectedApprType.includes(e?.VA_TYPE);
      }
    });
    setFilteredList(res);
  }, [selectedApprType]);

  const commonInfo = {
    S_COMPANY_CODE: empInfo?.COMPANY_CODE,
    S_DEPT_CODE: empInfo?.DEPT_CODE,
    S_EMP_NAME: empInfo?.EMP_NAME_LC,
    S_EMP_ID: empInfo?.EMP_ID,
    S_EMP_FLAG: 'Y',
    S_LINE_STATUS: '',

    SS_COMPANY_CODE: empInfo?.COMPANY_CODE,
    SS_EMP_ID: empInfo?.EMP_ID,
    SS_USER_ROLE: 'U',

    AUTH_GA: 'Y',
    AUTH_AM: 'Y',
  };

  const mount = async () => {
    setLoading(true);
    setApprFilter([allFilter, ...restFilter]);

    const payload1 = {
      ...commonInfo,
      DATE_GUBUN: 'VA_DATE',
      S_ADD_DATE_FROM: selectedDate.format('YYYYMMDD'),
      S_ADD_DATE_TO: selectedDate.format('YYYYMMDD'),
      TO_YEAR: selectedDate.format('YYYY'), // @@
    };
    const res1 = await Action.getInfoM(payload1);
    if (res1) {
      const dateS = dayjs(res1?.APPLY_S_DATE, 'YYYYMMDD').toDate();
      const dateE = dayjs(res1?.APPLY_E_DATE, 'YYYYMMDD').toDate();
      setFromDate(dateS);
      setToDate(dateE);
      const payload2 = {
        ...commonInfo,
        DATE_GUBUN: 'VA_DATE',
        S_ADD_DATE_FROM: res1?.APPLY_S_DATE,
        S_ADD_DATE_TO: res1?.APPLY_E_DATE,
      };
      const res2 = await Action.getListM(payload2);
      setStats(res1);
      setList(res2);
      setFilteredList(res2);
    } else {
      Alert.alert(
        trMsg('MOBILE_000030', '기초데이터 미설정'),
        trMsg('MOBILE_000166', '{value1}\n연차부여일이 미설정되었습니다.\n인사팀에 문의하세요.', { value1: selectedDate.format('YYYY-MM-DD') }),
        [{ text: trMsg('MOBILE_000549', '확인') }],
      );
    }
    setLoading(false);
  };

  const handelResearch = async () => {
    setLoading(true);
    const payload = {
      ...commonInfo,
      DATE_GUBUN: 'VA_DATE',
      S_ADD_DATE_FROM: dayjs(fromDate).format('YYYYMMDD'),
      S_ADD_DATE_TO: dayjs(toDate).format('YYYYMMDD'),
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
            {empInfo?.EMP_NAME_LC}{trMsg('MOBILE_000242', '님 휴가 현황입니다.')}
          </Text>
          <LVMovingDateOfArrow
            selectedDate={selectedDate}
            setSelectedDate={setSelectedDate}
            gap='year'
            content={
              `${Util.convertDateTime(stats?.APPLY_S_DATE)} ~ ${Util.convertDateTime(stats?.APPLY_E_DATE)}` ||
              '-'
            }
          />
          <LayoutOfStats stats={stats} />
          <LVButton
            title={trMsg('MOBILE_000061', '휴가 신청하기')}
            onPress={() => {
              movingScreen.navigate('LEA010201', stats);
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
                    movingScreen.navigate('LEA010301', e);
                  }}
                  contents={<DocuPreviewContent elem={e} key={i} />}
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
export default LEA010101;

const LayoutOfStats = (props: any) => {
  useLanguageVersion();
  const { stats } = props;
  return (
    <View style={{ marginTop: 16 }}>
      <View style={{ ...LVStyles.row, gap: 8 }}>
        <LVCard
          category='stat'
          label={trMsg('MOBILE_000051', '적용 일수')}
          value={stats?.VC_QTY}
          cardStyle={{ backgroundColor: '#F7F8FB' }}
          valueStyle={{ color: '#6A727B' }}
        />
        <LVCard
          category='stat'
          label={trMsg('MOBILE_000099', '사용 일수')}
          value={stats?.VC_QTY - stats?.REM_VC_QTY || 0}
          cardStyle={{ backgroundColor: '#EFFBFB' }}
          valueStyle={{ color: '#39CCCC' }}
        />
        <LVCard
          category='stat'
          label={trMsg('MOBILE_000132', '잔여 일수')}
          value={stats?.REM_VC_QTY - stats?.VALID_VA_QTY || 0}
          cardStyle={{ backgroundColor: '#EEF8FF' }}
          valueStyle={{ color: '#27A7FF' }}
        />
        <LVCard
          category='stat'
          label={trMsg('MOBILE_000109', '신청 일수')}
          value={stats?.VALID_VA_QTY}
          cardStyle={{ backgroundColor: '#F4F6F8' }}
          valueStyle={{ color: '#939DAA' }}
        />
      </View>
    </View>
  );
};

const DocuPreviewContent = (props: any) => {
  useLanguageVersion();
  const dateLocale = getLanguage() === 'EN' ? 'en' : 'ko';
  const { elem } = props;
  return (
    <>
      <View style={LVStyles.row}>
        <LVChip
          category='apprStatus'
          title={elem?.AP_STATUS_NAME}
          code={elem?.AP_STATUS}
        />
        <Text style={styles.labelText}>
          {elem?.JOB_NO} {elem?.CGRQ_JOB_NO ? ' / ' + elem?.CGRQ_JOB_NO : ''}
        </Text>
      </View>
      <View style={{ height: 16 }} />
      <View style={LVStyles.row}>
        <View
          style={{ ...LVStyles.row, justifyContent: 'flex-start', flex: 1 }}
        >
          <View style={{ width: 8 }} />
          <Text numberOfLines={1} style={styles.mainText}>
            {Util.convertDateTime(elem?.VAC_START)} (
            {dayjs(elem?.VAC_START).locale(dateLocale).format('ddd')}) {elem?.VA_TYPE_NAME}{' '}
          </Text>
          {elem?.CGRQ_JOB_NO && <Text style={styles.changeText}>{trMsg('MOBILE_000013', '변경')}</Text>}
          <Text numberOfLines={1} style={styles.mainText}>
            {elem?.CNT > 1 ? trMsg('MOBILE_000156', ' 외 {value1} 건', { value1: elem?.CNT - 1 }) : ``}
          </Text>
        </View>
        <Text
          numberOfLines={1}
          style={{
            ...styles.mainText,
            // @@ 연차미차감 건들만 하드코딩
            color: ['OD', 'OM', 'OA', 'VO', 'VOM', 'VOD'].includes(
              elem?.VA_TYPE,
            )
              ? LVColors.secondary
              : LVColors.primary,
          }}
        >
          {elem?.PERIOD} {trMsg('MOBILE_000008', '일')}
        </Text>
      </View>
    </>
  );
};

const allFilter = {
  HQCODE: 'ALL',
  get HQNAME() { return trMsg('MOBILE_000560', '전체'); },
};

let restFilter = [
  {
    HQCODE: ['VY', 'VM', 'VA', 'VH', 'VE'],
    get HQNAME() { return trMsg('MOBILE_000646', '연차'); },
  },
  {
    HQCODE: ['OD', 'OM', 'OA', 'VO', 'VOM', 'VOD'], // @@ 대체휴가는 공가가 아님
    get HQNAME() { return trMsg('MOBILE_000548', '공가'); },
  },
];

const styles = StyleSheet.create({
  labelText: {
    fontWeight: '600',
    color: '#939DAA',
  },
  mainText: {
    fontWeight: '700',
    fontSize: 14,
  },
  changeText: {
    color: '#FF676A',
    borderWidth: 1,
    borderRadius: 8,
    borderColor: '#FF676A',
    paddingHorizontal: 8,
  },
});
