import { getLanguage, trMsg, useLanguageVersion } from '@/src/i18n';
import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { Alert, Modal, StyleSheet, TouchableOpacity, View } from 'react-native';

import { useEmpStore } from '@/src/stores/empStore';
import { useLoginStore } from '@/src/stores/loginStore';
import { useRefreshStore } from '@/src/stores/refreshStore';
import { useSessionStore } from '@/src/stores/sessionStore';

import {
  Icon,
  KeyboardAwareScrollView,
  LVApprLineForm,
  LVButton,
  LVChip,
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
import Calendar from '@/src/components/LVCalendar';
import { Util } from '@/src/lib';
import { calendarTheme } from '@/src/theme/calendarTheme';
import {
  RouteProp,
  useIsFocused,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import dayjs from 'dayjs';
import 'dayjs/locale/ko';
import * as COMAction from '../Common/Action'; // API통신 (공통)
import * as WLOAction from '../WorkLog/Action'; // API통신 (달력)
import * as Action from './Action';

type RootStackParamList = {
  DetailScreen: undefined;
};
type DetailScreenRouteProp = RouteProp<RootStackParamList, 'DetailScreen'>;

const LEA020201 = () => {
  useLanguageVersion();
  const movingScreen = useNavigation();
  const route = useRoute<DetailScreenRouteProp>();

  const loginInfo = useLoginStore((state) => state.loginInfo);
  const setLoginInfo = useLoginStore((state) => state.setLoginInfo);
  const sessionInfo = useSessionStore((state) => state.sessionInfo);
  const setSessionInfo = useSessionStore((state) => state.setSessionInfo);
  const empInfo = useEmpStore((state) => state.empInfo);
  const setEmpInfo = useEmpStore((state) => state.setEmpInfo);
  const setLeaveRefresh = useRefreshStore((state) => state.setLeaveRefresh);

  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // mount API 기본 정보
  const [config, setConfig] = useState({});

  // 휴가 HD
  const [hd, setHd] = useState({
    REM_VC_QTY: route?.params?.REM_VC_QTY,
    VALID_VA_QTY: route?.params?.VALID_VA_QTY,
    PERIOD: 0,
  });
  // 휴가 DT
  const [infoList, setInfoList] = useState([]);
  const infoRef = useRef<any>(null);
  // 결재선
  const [approvalLine, setApprovalLine] = useState([]);
  const [isVisibleInfoModal, setIsVisibleInfoModal] = useState(false);

  useEffect(() => {
    mount();
  }, []);

  const mount = async () => {
    setLoading(true);
    const payload = {
      S_COMPANY_CODE: empInfo?.COMPANY_CODE,
      SS_COMPANY_CODE: empInfo?.COMPANY_CODE,
      SS_EMP_ID: empInfo?.EMP_ID,
      TO_YEAR: dayjs(new Date()).format('YYYY'),
    };

    const res = await Action.getClearInfoOfSchedule(payload);
    setConfig(res?.[0]);
    if (res?.[0]?.LOBOR_DATE) {
      const { loborSdate, loborEdate } = parseLoborDate(res?.[0]?.LOBOR_DATE);
      const today = dayjs(new Date()).format('YYYYMMDD');
      const isInRange = today >= loborSdate && today <= loborEdate;
      if (!isInRange) {
        Alert.alert(
          trMsg('MOBILE_000547', '알림'),
          trMsg(
            'MOBILE_000375',
            '오늘({value1})은\n신청 가능 기간이 아닙니다.\n\n* 신청 가능 기간: \n{value2} ~ {value3}',
            {
              value1: Util.convertDateTime(today),
              value2: Util.convertDateTime(loborSdate),
              value3: Util.convertDateTime(loborEdate),
            },
          ),
          [
            {
              text: trMsg('MOBILE_000549', '확인'),
              onPress: () => {
                movingScreen.goBack();
              },
            },
          ],
        );
      }
    }

    setLoading(false);
  };

  const parseLoborDate = (LOBOR_DATE: string) => {
    const [start, end] = LOBOR_DATE.split('~').map((v) =>
      v.trim().replaceAll('/', ''),
    );

    return {
      loborSdate: start,
      loborEdate: end,
    };
  };

  useEffect(() => {
    if (!Util.isEmpty(infoList)) {
      const getTotalDAY_02 = (infoList) => {
        return infoList.reduce((sum, item) => {
          return sum + Number(item.DAY_02 || 0);
        }, 0);
      };

      const total = getTotalDAY_02(infoList);
      setHd({ ...hd, PERIOD: total });
    }
  }, [infoList]);

  /**
   * 비즈니스 로직 확인용
   */
  const checkLogic = async () => {
    if (Util.isEmpty(approvalLine)) {
      Util.toastMsg(trMsg('MOBILE_000002', '결재선을 선택하세요'), 'info');
      return false;
    }
    if (Util.isEmpty(infoList)) {
      Util.toastMsg(trMsg('MOBILE_000042', '신청정보를 선택하세요'), 'info');
      return false;
    }
    if (route?.params?.REM_VC_QTY !== hd?.PERIOD) {
      Util.toastMsg(
        trMsg('MOBILE_000419', "잔여연차 '{value1}일'만큼 신청하세요", {
          value1: route?.params?.REM_VC_QTY,
        }),
        'info',
      );
      return false;
    }

    return true;
  };

  const handleSubmit = async () => {
    const isCheck = await checkLogic();
    if (!isCheck) {
      return;
    }

    const commonInfo = {
      S_COMPANY_CODE: empInfo?.COMPANY_CODE,
      S_DEPT_CODE: empInfo?.DEPT_CODE,
      S_EMP_NAME: empInfo?.EMP_NAME_LC,
      S_EMP_ID: empInfo?.EMP_ID,
      S_EMP_FLAG: 'Y',
    };

    let etcInfo = {};
    const firstVaType = infoList?.[0]?.VA_TYPE;

    if (categoryOfVaType.V.includes(firstVaType)) {
      // @@ 하드코딩 반드시 수정!
      etcInfo = { R_VA_TYPE: 'V', REASON_TYPE: 'P', REASON_CODE: 'P1' };
    }
    const param = { ...commonInfo, ...hd, ...config, ...etcInfo };

    setLoading(true);
    const result = await Action.saveApprovalOfSchedule(
      param,
      infoList,
      approvalLine,
    );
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
          extraScrollHeight={180}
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
              title={trMsg('MOBILE_000563', '신청정보')}
              children={
                <View style={{ ...LVStyles.row, flex: 1 }}>
                  {Util.isEmpty(infoList) ? (
                    <Text style={{ color: '#939DAA' }}>
                      {trMsg('MOBILE_000007', '우측버튼을 선택하세요.')}
                    </Text>
                  ) : (
                    <View style={{ flex: 1 }}>
                      {infoList?.map((e, i) => (
                        <View
                          style={[
                            styles.infoListView,
                            infoList?.length > 1 && {
                              marginTop: i === 0 ? 8 : 0,
                              marginBottom: i === infoList?.length - 1 ? 8 : 2,
                            },
                          ]}
                        >
                          <LVChip
                            category='info'
                            leftText={e?.DISP_VA_DATE}
                            rightText={`${e?.HQNAME_03} (${e?.DAY_02})`}
                            i={i}
                          />
                        </View>
                      ))}
                    </View>
                  )}
                  <AddNEditIconButton
                    onVisible={setIsVisibleInfoModal}
                    data={infoList}
                  />
                </View>
              }
            />
            <LVFormOfContents
              children={
                <View style={[LVStyles.row, { flex: 1, marginVertical: 12 }]}>
                  <LeaveDayItem
                    label={trMsg('MOBILE_000131', '잔여 연차')}
                    value={route?.params?.REM_VC_QTY}
                  />
                  <Text style={styles.operatorText}>-</Text>
                  <LeaveDayItem
                    label={trMsg('MOBILE_000108', '신청 연차')}
                    value={hd?.PERIOD}
                  />
                  <Text style={styles.operatorText}>=</Text>
                  <LeaveDayItem
                    label={trMsg('MOBILE_000124', '이후 연차')}
                    value={route?.params?.REM_VC_QTY - hd?.PERIOD}
                  />
                </View>
              }
            />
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
      {isVisibleInfoModal && (
        <LVModal
          category='entire'
          title={trMsg('MOBILE_000063', '휴가일자와 종류를 추가하세요.')}
          buttonText={trMsg('MOBILE_000552', '선택')}
          contents={<ContentsOfInfo ref={infoRef} route={route} />}
          onVisible={setIsVisibleInfoModal}
          onOk={() => {
            // 1. 자식에서 선택값 가져오기
            const { leaveInfoList } = infoRef.current.getSelectedValues();
            if (Util.isEmpty(leaveInfoList)) {
              Util.toastMsg(
                trMsg('MOBILE_000039', '선택된 신청정보가 없습니다.'),
                'info',
              );
              return;
            }
            // 2. infoList에 추가
            setInfoList(leaveInfoList);
            // 3. 모달 닫기
            setIsVisibleInfoModal(false);
          }}
          buttonTop={0}
        />
      )}
      {loading && <LVLoadingIndicator />}
      {confirming && <LVConfirmIndicator />}
    </SafeAreaView>
  );
};
export default LEA020201;

const AddNEditIconButton = (props) => {
  const { onVisible, data } = props;
  return (
    <TouchableOpacity
      onPress={() => {
        onVisible(true);
      }}
      style={LVStyles.iconWrap}
    >
      <Icon
        name={Util.isEmpty(data) ? 'plus' : 'text-box-edit-outline'}
        color='#27A7FF'
      />
    </TouchableOpacity>
  );
};

const LeaveDayItem = ({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) => (
  <View style={styles.leavedayCalculation}>
    <Text style={styles.leaveDayLabel}>{label}</Text>
    <Text style={styles.leaveDayValue}>{value}</Text>
  </View>
);

const ContentsOfInfo = forwardRef((props: any, ref) => {
  useLanguageVersion();
  const dateLocale = getLanguage() === 'EN' ? 'en' : 'ko';
  const { route } = props;

  const isFocused = useIsFocused();

  const [leaveTypeList, setLeaveTypeList] = useState([]);
  const [selectedInfo, setSelectedInfo] = useState({});
  const [leaveInfoList, setLeaveInfoList] = useState([]);

  const [calDispList, setCalDispList] = useState({});
  const [isVisibleVaTypeModal, setIsVisibleVaTypeModal] = useState(false);

  useImperativeHandle(ref, () => ({
    getSelectedValues: () => ({
      leaveInfoList,
    }),
  }));

  useEffect(() => {
    if (isFocused) {
      let initYearMonth = !Util.isEmpty(selectedInfo?.date)
        ? selectedInfo?.date?.replace(/-/g, '').substring(0, 6)
        : dayjs().format('YYYYMM');
      mount(initYearMonth);
    }
  }, [isFocused]);

  useEffect(() => {
    // 휴가 종류까지 선택하면 값 reset
    if (!Util.isEmpty(selectedInfo?.HQCODE)) {
      // 연차, 공가, 대휴에 따른 동일 타입만 선택 가능한 로직
      const type1 = ['VY', 'VM', 'VA', 'VH', 'VE']; // 연차
      const type2 = ['OD', 'OM', 'OA']; // 공가
      const type3 = ['VO', 'VOM', 'VOD']; // 대휴

      const getType = (hqCode: string) => {
        if (type1.includes(hqCode)) return 'type1';
        if (type2.includes(hqCode)) return 'type2';
        if (type3.includes(hqCode)) return 'type3';
        return null;
      };

      const validateLeaveType = (
        selectedInfo: { HQCODE: string },
        leaveInfoList: { HQCODE: string }[],
      ) => {
        const selectedType = getType(selectedInfo.HQCODE);

        const hasDifferentType = leaveInfoList.some(
          (item) => getType(item.HQCODE) !== selectedType,
        );

        if (hasDifferentType) {
          alert(
            trMsg('MOBILE_000032', '동일한 휴가 유형만 선택할 수 있습니다.'),
          );
          return false;
        }
        return true;
      };
      const result = validateLeaveType(selectedInfo, leaveInfoList);
      if (result) {
        setLeaveInfoList([...leaveInfoList, selectedInfo]);
        setSelectedInfo({});
        setIsVisibleVaTypeModal(false);
      }
    }
  }, [selectedInfo]);

  const mount = async (yearMonthParam: string) => {
    let res = await COMAction.getPopup('PC0008T', {
      VA_TYPE_CODE: '연차',
      WEB_YN: 'Y',
      GCODE: 'VA_TYPE',
      USER_LANG: getLanguage(),
    });

    res = res
      .filter((e) => sortedArr.includes(e?.HQCODE))
      .map((e) => ({
        ...e,
        ...(customVaType[e.HQCODE] || {}),
      }));

    const sorted = res.sort(
      (a, b) => sortedArr.indexOf(a.HQCODE) - sortedArr.indexOf(b.HQCODE),
    );

    setLeaveTypeList(sorted);

    const payload = {
      YEAR_MONTH: yearMonthParam,
      WA_GUBUN: 'GW', // GW(일반)으로 값고정 (나머지 미사용)
    };
    const resOfCal = await WLOAction.getInfoM(payload); // @@ 달력 변경 데이터 넣기
    const obj = {};
    if (!Util.isEmpty(resOfCal)) {
      resOfCal?.HD?.filter((item) =>
        ['HOLIDAY', 'WEEKEND'].includes(item.M_TYPE),
      )
        .map((item) => item.M_DATE)
        .forEach(
          (key: string, i: number) =>
            (obj[key] = {
              customStyles: {
                text: {
                  color: '#FF585B',
                },
              },
            }),
        );
      setCalDispList(obj);
    }
  };

  function toColumnGrid(list, columnCount = 3) {
    const columns = Array.from({ length: columnCount }, () => []);
    list.forEach((item, i) => {
      columns[i % columnCount].push(item);
    });
    // row 우선 변환 (세로 3줄, 가로로)
    const maxRowLen = Math.max(...columns.map((col) => col.length));
    const grid = [];
    for (let r = 0; r < maxRowLen; r++) {
      grid.push(columns.map((col) => col[r] || null));
    }
    return grid; // [ [1,4,7], [2,5,8], [3,6,null] ]
  }
  const columnCount = 3;
  const grid = toColumnGrid(leaveTypeList, columnCount);

  return (
    <View style={{ justifyContent: 'flex-start' }}>
      {/* 신청정보_휴가일자 션택영역 */}
      <View>
        <Calendar
          onDayPress={(day: any) => {
            const YYYYMMDD = day.dateString.replace('-', '').replace('-', '');

            const found = leaveInfoList.some((item) => {
              return item.date === day.dateString;
            });
            if (found) {
              Alert.alert(
                trMsg('MOBILE_000547', '알림'),
                trMsg('MOBILE_000047', '이미 선택한 휴가일자입니다!'),
                [{ text: trMsg('MOBILE_000549', '확인') }],
              );
              return;
            }
            const isWeekendAndHoliday = !!calDispList[day.dateString];
            if (isWeekendAndHoliday) {
              Alert.alert(
                trMsg('MOBILE_000547', '알림'),
                trMsg(
                  'MOBILE_000674',
                  '공휴일과 주말을 제외한 평일만 선택할 수 있습니다.',
                ),
                [{ text: trMsg('MOBILE_000549', '확인') }],
              );
              return;
            }
            if (
              route?.params?.APPLY_S_DATE > YYYYMMDD ||
              route?.params?.APPLY_E_DATE < YYYYMMDD
            ) {
              Alert.alert(
                trMsg('MOBILE_000547', '알림'),
                trMsg(
                  'MOBILE_000045',
                  '연차 신청 가능 일자가 아닙니다! \n * 신청 가능 기간: {value1}~{value2}',
                  {
                    value1: route?.params?.APPLY_S_DATE,
                    value2: route?.params?.APPLY_E_DATE,
                  },
                ),
                [{ text: trMsg('MOBILE_000549', '확인') }],
              );
              return;
            }
            const tempDate = dayjs(day?.dateString, 'YYYY-MM-DD').locale(
              dateLocale,
            );
            setSelectedInfo({
              ...selectedInfo,
              date: day.dateString,
              VA_DATE: day.dateString.replace('-', '').replace('-', ''),
              DISP_VA_DATE: `${day.dateString} (${tempDate.format('ddd')})`,
            });
            setIsVisibleVaTypeModal(true);
          }}
          onMonthChange={(month: any) => {
            const date = month.dateString;
            setSelectedInfo({
              date,
            });
            const yearMonth = date.replace(/-/g, '').substring(0, 6);
            mount(yearMonth);
          }}
          markingType='custom'
          markedDates={{
            ...calDispList,
            [selectedInfo?.date]: {
              selected: true,
              disableTouchEvent: true,
              selectedDotColor: 'orange',
            },
          }}
          monthFormat={trMsg('MOBILE_000025', 'yyyy년 M월')}
          renderArrow={(direction: any) => (
            <Icon
              name={direction === 'left' ? 'chevron-left' : 'chevron-right'}
              color='gray'
            />
          )}
          theme={calendarTheme}
        />
      </View>
      {/* 선택한 신청정보 표시영역 */}
      <View style={styles.selectedDisp}>
        <ScrollView style={{ width: '100%' }}>
          <View style={{ alignItems: 'center' }}>
            {leaveInfoList.map((e: any, i: number) => (
              <View style={styles.chipView}>
                <LVChip
                  category='info'
                  leftText={e?.DISP_VA_DATE}
                  rightText={`${e?.HQNAME_03} (${e?.DAY_02})`}
                  i={i}
                  onPress={() => {
                    setLeaveInfoList((prev) =>
                      prev.filter((_, idx) => idx !== i),
                    );
                  }}
                />
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
      {/* 신청정보_휴가종류 션택영역 */}
      {isVisibleVaTypeModal && (
        <Modal
          transparent
          animationType='fade'
          onRequestClose={() => {
            setIsVisibleVaTypeModal(false);
          }}
        >
          <View style={LVStyles.overlay}>
            <LVModal
              title={trMsg('MOBILE_000010', '종류를 선택하세요')}
              buttonText={trMsg('MOBILE_000552', '선택')}
              contents={
                <View style={styles.modalView}>
                  {grid.map((row, rowIdx) => {
                    return (
                      <View key={rowIdx} style={styles.modalInsideView}>
                        {row.map((item, colIdx) =>
                          item ? (
                            <TouchableOpacity
                              key={item?.HQCODE || colIdx}
                              onPress={() => {
                                if (selectedInfo?.date) {
                                  setSelectedInfo({
                                    ...selectedInfo,
                                    ...item,
                                    PERIOD: item.DAY_01, // @@ 좋은방식인지 생각해보기
                                    VA_PERIOD: item.DAY_02, // @@ 좋은방식인지 생각해보기
                                    VA_TYPE: item.HQCODE, // @@ 좋은방식인지 생각해보기
                                    VA_TYPE_NAME: item.HQNAME, // @@ 좋은방식인지 생각해보기
                                  });
                                } else {
                                  Util.toastMsg(
                                    trMsg(
                                      'MOBILE_000062',
                                      '휴가일자를 선택하세요!',
                                    ),
                                    'info',
                                  );
                                }
                              }}
                              activeOpacity={0.8}
                              style={{
                                marginRight: colIdx < columnCount - 1 ? 8 : 0,
                              }}
                            >
                              <LVChip
                                category='type'
                                content={item?.HQNAME_02}
                                subContent={item?.HQNAME_01}
                                chipStyle={{
                                  width: 60,
                                  borderColor:
                                    selectedInfo?.HQCODE === item?.HQCODE
                                      ? '#39CCCC'
                                      : '#6A727B',
                                }}
                                textStyle={{
                                  color:
                                    selectedInfo?.HQCODE === item?.HQCODE
                                      ? '#39CCCC'
                                      : '#6A727B',
                                }}
                              />
                            </TouchableOpacity>
                          ) : (
                            // 마지막 줄이 비는 경우, 빈 뷰로 공간 맞추기
                            <View
                              key={colIdx}
                              style={{
                                width: 60,
                                marginRight: colIdx < columnCount - 1 ? 8 : 0,
                              }}
                            />
                          ),
                        )}
                      </View>
                    );
                  })}
                </View>
              }
              onVisible={setIsVisibleVaTypeModal}
              onOk={() => {}}
            />
          </View>
        </Modal>
      )}
    </View>
  );
});

const sortedArr = ['VY', 'VM', 'VA'];

const customVaType = {
  VY: {
    get HQNAME_01() {
      return trMsg('MOBILE_000646', '연차');
    },
    get HQNAME_02() {
      return trMsg('MOBILE_000503', '종일');
    },
    get HQNAME_03() {
      return trMsg('MOBILE_000646', '연차');
    },
    DAY_01: 1,
    DAY_02: 1,
  },
  VM: {
    get HQNAME_01() {
      return trMsg('MOBILE_000648', '반차');
    },
    get HQNAME_02() {
      return trMsg('MOBILE_000501', '오전');
    },
    get HQNAME_03() {
      return trMsg('MOBILE_000506', '오전반차');
    },
    DAY_01: 0.5,
    DAY_02: 0.5,
  },
  VA: {
    get HQNAME_01() {
      return trMsg('MOBILE_000648', '반차');
    },
    get HQNAME_02() {
      return trMsg('MOBILE_000502', '오후');
    },
    get HQNAME_03() {
      return trMsg('MOBILE_000507', '오후반차');
    },
    DAY_01: 0.5,
    DAY_02: 0.5,
  },
};

const categoryOfVaType = {
  V: ['VY', 'VM', 'VA', 'VH', 'VE'], // 연차
  O: ['OD', 'OM', 'OA'], // 공가
  VO: ['VO', 'VOM', 'VOD'], // 대휴
};

const styles = StyleSheet.create({
  selectedDisp: {
    borderTopWidth: 1,
    borderTopColor: '#F0F2F6',
    padding: 8,
  },
  chipView: {
    justifyContent: 'center',
    marginBottom: 8,
  },
  modalView: {
    padding: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    padding: 16,
    borderBottomWidth: 1,
    borderTopWidth: 1,
    borderColor: '#D5DCE5',
  },
  infoListView: {
    justifyContent: 'center',
  },
  leavedayCalculation: {
    margin: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalInsideView: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  leaveDayLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  leaveDayValue: {
    fontSize: 20,
    fontWeight: '700',
  },
  operatorText: {
    fontSize: 20,
    fontWeight: '700',
  },
});
