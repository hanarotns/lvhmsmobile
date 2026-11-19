import { getLanguage, trMsg, useLanguageVersion } from '@/src/i18n';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';

import { useEmpStore } from '@/src/stores/empStore';
import { useLoginStore } from '@/src/stores/loginStore';
import { useRefreshStore } from '@/src/stores/refreshStore';
import { useSessionStore } from '@/src/stores/sessionStore';

import {
  LVCard,
  LVChip,
  LVFilter,
  LVFilterBottomSheet,
  LVLoadingIndicator,
  LVNoData,
  LVProfileImage,
  LVStyles,
  SafeAreaView,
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
import * as COMAction from '../Common/Action';
import * as Action from './Action';
dayjs.locale('ko');

const PAGE_SIZE = 100;

const APR010101 = () => {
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

  const [page, setPage] = useState(1);

  const [stats, setStats] = useState({});
  const [list, setList] = useState([]);
  const [selectedCards, setSelectedCards] = useState<string[]>(['pending']);
  const [apprFilter, setApprFilter] = useState([]);
  const [selectedApprType, setSelectedApprType] = useState('ALL');
  const [selectedDate, setSelectedDate] = useState(dayjs(new Date()));
  const [fromDate, setFromDate] = useState<Date>(new Date());
  const [toDate, setToDate] = useState<Date>(new Date());

  const filteredList = useMemo(
    () =>
      list.filter((e) => {
        const matchesCard = selectedCards.some((card) => {
          switch (card) {
            case 'complete':
              return ['A', 'R'].includes(e.AP_STATUS);
            case 'pending':
              return e.AP_STATUS === 'S' && e.STEP === 'M';
            case 'progress':
              return e.AP_STATUS === 'S' && e.STEP === 'I';
            default:
              return false;
          }
        });

        return (
          matchesCard &&
          (selectedApprType === 'ALL' || e.RQ_TYPE === selectedApprType)
        );
      }),
    [selectedCards, selectedApprType, list],
  );
  const listRef = useRef<FlatList>(null);
  const visibleList = useMemo(
    () => filteredList.slice(0, page * PAGE_SIZE),
    [filteredList, page],
  );
  const hasMore = visibleList.length < filteredList.length;

  const bottomSheetRef = useRef<BottomSheetModal>(null);
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  const onPressFilter = () => {
    if (isFilterOpen) {
      bottomSheetRef.current?.dismiss();
    } else {
      bottomSheetRef.current?.present();
    }
  };
  const toggleCard = (key: string) => {
    setPage(1);
    setSelectedCards([key]);
    // @@ 임시로
    // setSelectedCards((prev) =>
    //   prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    // );
  };
  const handleApprTypeChange = (type: string) => {
    setPage(1);
    setSelectedApprType(type);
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
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [filteredList]);

  const mount = async () => {
    setLoading(true);

    // 결재 타입 조회
    let resOfApprType = await COMAction.getCode('code', 'PC0001', {
      GCODE: 'RQ_TYPE',
    });
    handleApprTypeChange('ALL');
    resOfApprType = resOfApprType.filter((e) => {
      return sortedArr.includes(e?.HQCODE); // @@  모바일에서 사용되는 문서종류만 하드코딩
    });

    const sorted = resOfApprType.sort(
      (a, b) => sortedArr.indexOf(a.HQCODE) - sortedArr.indexOf(b.HQCODE),
    );
    setApprFilter([allFilter, ...resOfApprType]);

    // 통계리스트 조회
    const dateS = selectedDate.add(-3, 'month').toDate();
    const dateE = selectedDate.toDate();
    setFromDate(dateS);
    setToDate(dateE);
    await getDashboard(dateS, dateE);

    setLoading(false);
  };

  const handelResearch = async () => {
    setLoading(true);
    await getDashboard(fromDate, toDate);
    setLoading(false);
  };

  const getDashboard = async (fDate?: Date, tDate?: Date) => {
    setLoading(true);

    const payload2 = {
      S_RQ_TYPE_MULTI: sortedArr,
      S_ADD_DATE_FROM: fDate
        ? dayjs(fDate).format('YYYYMMDD')
        : selectedDate.add(-3, 'month').format('YYYYMMDD'),
      S_ADD_DATE_TO: tDate
        ? dayjs(tDate).format('YYYYMMDD')
        : selectedDate.format('YYYYMMDD'),
      S_COMPANY_CODE: empInfo?.COMPANY_CODE,
      SS_EMP_ID: empInfo?.EMP_ID,
      SS_COMPANY_CODE: empInfo?.COMPANY_CODE,
      ADMIN_AUTH_CHK: 'N',
    };

    const res = await Action.getDashboardM(payload2);
    setStats(res?.[0]);
    setPage(1);
    setList(res ?? []);

    setLoading(false);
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
      <FlatList
        ref={listRef}
        style={{ flex: 1 }}
        data={visibleList}
        keyExtractor={(item, index) => `${item?.JOB_NO}_${index}`}
        contentContainerStyle={{ flexGrow: 1 }}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={5}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
        onEndReached={() => {
          if (hasMore && !loading) {
            setPage((current) => current + 1);
          }
        }}
        onEndReachedThreshold={0.2}
        ListHeaderComponent={
          <View style={[LVStyles.header, styles.listHeader]}>
            <Text style={LVStyles.headerText}>
              {empInfo?.EMP_NAME_LC}
              {trMsg('MOBILE_000238', '님 결재 현황입니다.')}
            </Text>
            <LayoutOfStats
              stats={stats}
              toggleCard={toggleCard}
              selectedCards={selectedCards}
            />
            <LVFilter
              apprFilter={apprFilter}
              selectedApprType={selectedApprType}
              setSelectedApprType={handleApprTypeChange}
              filteredList={filteredList}
            />
          </View>
        }
        renderItem={({ item: e }) => (
          <LVCard
            category='docuPreview'
            onPress={() => {
              if (['ND', 'NC'].includes(e.RQ_TYPE)) {
                movingScreen.navigate('OVT010301', e);
              } else if (['VA'].includes(e.RQ_TYPE)) {
                movingScreen.navigate('LEA010301', e);
              } else if (['VS'].includes(e.RQ_TYPE)) {
                movingScreen.navigate('LEA020301', e);
              } else if (['CT'].includes(e.RQ_TYPE)) {
                movingScreen.navigate('ETC010403', e);
              }
            }}
            contents={<DocuPreviewContent elem={e} />}
          />
        )}
        ListEmptyComponent={<LVNoData />}
      />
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
export default APR010101;

const LayoutOfStats = (props: any) => {
  useLanguageVersion();
  const { stats, toggleCard, selectedCards } = props;
  return (
    <View style={{ ...LVStyles.row, gap: 8 }}>
      <LVCard
        category='stat'
        label={trMsg('MOBILE_000379', '완료 문서')}
        onPress={() => toggleCard('complete')}
        value={stats?.END_CNT}
        cardStyle={{
          backgroundColor: '#F7F8FB',
          height: 112,
          borderColor: '#939DAA',
          borderWidth: selectedCards.includes('complete') ? 2 : 0,
        }}
        valueStyle={{ color: '#939DAA' }}
      />
      <LVCard
        category='stat'
        label={trMsg('MOBILE_000201', '결재할 문서')}
        onPress={() => toggleCard('pending')}
        value={stats?.MY_CNT}
        cardStyle={{
          backgroundColor: '#EEF8FF',
          height: 112,
          borderColor: '#27A7FF',
          borderWidth: selectedCards.includes('pending') ? 2 : 0,
        }}
        valueStyle={{ color: '#27A7FF' }}
      />
      <LVCard
        category='stat'
        label={trMsg('MOBILE_000452', '진행 문서')}
        onPress={() => toggleCard('progress')}
        value={stats?.IN_CNT}
        cardStyle={{
          backgroundColor: '#EBEFF5',
          height: 112,
          borderColor: '#003282',
          borderWidth: selectedCards.includes('progress') ? 2 : 0,
        }}
        valueStyle={{ color: '#003282' }}
      />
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
        <View style={LVStyles.row}>
          <LVChip
            category='apprStatus'
            title={elem?.AP_STATUS_NAME}
            code={elem?.AP_STATUS}
            style={{ flex: 1 }}
          />
          <View style={{ width: 8 }} />
          <Text style={styles.mainText}>{`${elem?.RQ_TYPE_NAME}`}</Text>
        </View>
        <Text style={styles.docuPreviewText}>{elem?.JOB_NO}</Text>
      </View>
      <View style={{ height: 16 }} />
      <View style={{ ...LVStyles.row, flex: 1 }}>
        <View
          style={{
            ...LVStyles.row,
            flex: 0.7,
            gap: 8,
          }}
        >
          <Text style={styles.mainText}>
            {`${Util.convertDateTime(elem?.RQ_DATE)} (${dayjs(elem?.RQ_DATE).locale(dateLocale).format('ddd')})`}
          </Text>
          <Text style={styles.flagText}>
            {elem?.VA_TYPE &&
              (['OD', 'OM', 'OA', 'VO', 'VOM', 'VOD'].includes(elem?.VA_TYPE)
                ? trMsg('MOBILE_000548', '공가')
                : trMsg('MOBILE_000646', '연차'))}
          </Text>
          <Text numberOfLines={1} ellipsizeMode='tail' style={styles.labelText}>
            {elem?.REASON}
          </Text>
        </View>
        <View style={{ ...LVStyles.row, flex: 0.3, gap: 8 }}>
          <LVProfileImage
            imgStyle={styles.profileImg}
            path={elem?.PICTURE_PATH}
          />
          <Text style={styles.mainText}>{elem?.RQ_EMP_NAME}</Text>
        </View>
      </View>
    </>
  );
};

const sortedArr = ['VA', 'ND', 'NC', 'VS', 'CT'];

const allFilter = {
  HQCODE: 'ALL',
  get HQNAME() {
    return trMsg('MOBILE_000560', '전체');
  },
};

const styles = StyleSheet.create({
  listHeader: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F1F1',
  },
  labelText: {
    fontWeight: '600',
    color: '#939DAA',
    flex: 1,
  },
  mainText: {
    fontWeight: '700',
    fontSize: 16,
  },
  profileImg: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  docuPreviewText: {
    fontWeight: '600',
    color: '#939DAA',
  },
  flagText: {
    fontWeight: '600',
  },
});
