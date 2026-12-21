import { trMsg, useLanguageVersion } from '@/src/i18n';
import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, TouchableOpacity, View } from 'react-native';

import { useEmpStore } from '@/src/stores/empStore';
import { useLoginStore } from '@/src/stores/loginStore';
import { useRefreshStore } from '@/src/stores/refreshStore';
import { useSessionStore } from '@/src/stores/sessionStore';

import {
  LVApprLineForm,
  LVButton,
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
import { useNavigation } from '@react-navigation/native';
import { Input } from '@ui-kitten/components';
import dayjs from 'dayjs';
import 'dayjs/locale/ko';
import * as COMAction from '../Common/Action'; // API통신 (공통)
import * as Action from './Action';

const OVT010201 = () => {
  useLanguageVersion();
  const movingScreen = useNavigation();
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

  const [otEmpInfo, setOtEmpInfo] = useState({});
  const [regularEmpInfo, setRegularEmpInfo] = useState({});
  const [accumulatedHours, setAccumulatedHours] = useState({});
  const [approvalLine, setApprovalLine] = useState([]);
  const [fromDateTime, setFromDateTime] = useState<Date>(new Date());
  const [toDateTime, setToDateTime] = useState<Date>(new Date());
  const [overtimeTypeList, setOvertimeTypeList] = useState([]);
  const [selectedType, setSelectedType] = useState({});
  const [overtimeInfo, setOvertimeInfo] = useState({}); // 시간외 결재문서 정보

  useEffect(() => {
    mount();
  }, []);

  const mount = async () => {
    setLoading(true);

    const payload1 = {
      COMPANY_CODE: empInfo?.COMPANY_CODE,
      EMP_ID: empInfo?.EMP_ID,
      ND_DATE: dayjs(fromDateTime).format('YYYYMMDD'),
    };
    const res1 = await Action.getAccumulatedHours('nd', payload1);
    setAccumulatedHours(res1);
    const payload2 = {
      EMP_ID: empInfo?.EMP_ID,
    };
    const res2 = await Action.getClearInfo(payload2);
    setOtEmpInfo(res2);
    if (res2) {
      let res3 = await COMAction.getCode('code', 'PC0001', {
        GCODE: 'ND_TYPE',
      });
      // @@ OT_LEVEL, 조직/사원의 연장정보까지 고려 필요
      let includedType = [''];
      if (res2?.OT_LEVEL == '0') {
        includedType = [''];
        Alert.alert(
          trMsg('MOBILE_000547', '알림'),
          trMsg(
            'MOBILE_000360',
            '연장 불가능한 연장레벨입니다.\n인사팀에 문의하세요',
          ),
          [{ text: trMsg('MOBILE_000549', '확인') }],
        );
      } else if (['1', '3'].includes(res2?.OT_LEVEL)) {
        includedType = ['DU'];
      } else if (res2?.OT_LEVEL == '2') {
        includedType = ['OT', 'XX', 'HO', 'HM']; // @@ 추가연장 제외 하드코딩
      }
      res3 = res3?.filter((e: object) => {
        return includedType.includes(e?.HQCODE);
      });
      setOvertimeTypeList(res3);
    }

    const res3 = await Action.getUserWSEInfo(payload1);
    setRegularEmpInfo(res3);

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
    if (Util.isEmpty(selectedType)) {
      Util.toastMsg(trMsg('MOBILE_000010', '종류를 선택하세요'), 'info');
      return false;
    }
    if (!fromDateTime) {
      Util.toastMsg(trMsg('MOBILE_000342', '시작일시를 입력하세요'), 'info');
      return false;
    }
    if (!toDateTime) {
      Util.toastMsg(trMsg('MOBILE_000435', '종료일시를 입력하세요'), 'info');
      return false;
    }
    if (Util.isEmpty(overtimeInfo?.REASON)) {
      Util.toastMsg(trMsg('MOBILE_000236', '내용을 입력하세요'), 'info');
      return false;
    }

    return true;
  };

  const handleSubmit = async () => {
    const isCheck = await checkLogic();
    if (!isCheck) {
      return;
    }

    const body = {
      ND_DATE: dayjs(fromDateTime).format('YYYYMMDD'),
      START_TIME:
        selectedType?.HQCODE === 'OT' ? '' : dayjs(fromDateTime).format('HHmm'),
      CLOSING_DATE: dayjs(toDateTime).format('YYYYMMDD'),
      CLOSING_TIME: dayjs(toDateTime).format('HHmm'),
      ND_TYPE: selectedType?.HQCODE,
      HOLI_GUBUN: selectedType?.HQCODE === 'HO' ? 'Y' : 'N',
      MORN_GUBUN: selectedType?.HQCODE === 'XX' ? 'Y' : 'N',
      HOME_GUBUN: selectedType?.HQCODE === 'HM' ? 'Y' : 'N',
      DUTY_GUBUN: selectedType?.HQCODE === 'DU' ? 'Y' : 'N',
      REASON: overtimeInfo?.REASON,
      DEPT_CODE: otEmpInfo?.DEPT_CODE,
      DEPT_NAME: otEmpInfo?.DEPT_NAME,
      EMP_NAME: otEmpInfo?.EMP_NAME,
      EMP_ID: otEmpInfo?.EMP_ID,
      POSITION_CODE: otEmpInfo?.POSITION_CODE,
      POSITION_NAME: otEmpInfo?.POSITION_NAME,
      OT_LEVEL: otEmpInfo?.OT_LEVEL,
    };
    setLoading(true);
    const result = await Action.saveApproval('nd', body, approvalLine);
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

  const handleBothDate = async (value) => {
    if (Util.isEmpty(selectedType)) {
      Util.toastMsg(trMsg('MOBILE_000436', '종류를 먼저 선택하세요'), 'info');
      return false;
    }
    setFromDateTime(value);
    setToDateTime(value);
  };

  const handleSelected = async (p) => {
    setSelectedType(p);
    // 연장 구분에 따른 시작 종료 일시 초기값 설정하기
    if (regularEmpInfo?.NORMAL_ON_TIME && regularEmpInfo?.NORMAL_OFF_TIME) {
      const onTime = dayjs(
        regularEmpInfo?.NORMAL_ON_TIME,
        'YYYYMMDDHHmm',
      ).toDate();
      const offTime = dayjs(
        regularEmpInfo?.NORMAL_OFF_TIME,
        'YYYYMMDDHHmm',
      ).toDate();
      if (p?.HQCODE === 'XX') {
        const onTimeBefore30min = new Date(onTime.getTime() - 30 * 60 * 1000);
        setFromDateTime(onTimeBefore30min);
        setToDateTime(onTime);
      } else {
        setFromDateTime(onTime);
        setToDateTime(offTime);
      }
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
        <ScrollView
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
              title={trMsg('MOBILE_000009', '종류')}
              children={
                <View style={styles.typeListView}>
                  {overtimeTypeList?.map((e: any) => (
                    <TouchableOpacity onPress={() => handleSelected(e)}>
                      <LVChip
                        category='type'
                        content={e.HQNAME}
                        chipStyle={{
                          borderColor:
                            selectedType?.HQCODE === e?.HQCODE
                              ? '#FF9E3C'
                              : '#6A727B',
                        }}
                        textStyle={{
                          color:
                            selectedType?.HQCODE === e?.HQCODE
                              ? '#FF9E3C'
                              : '#6A727B',
                        }}
                      />
                    </TouchableOpacity>
                  ))}
                </View>
              }
            />
            <LVFormOfContents
              title={trMsg('MOBILE_000106', '시작일시')}
              children={
                <LVDateTimePicker
                  date={fromDateTime}
                  setDate={handleBothDate}
                />
              }
            />
            <LVFormOfContents
              title={trMsg('MOBILE_000137', '종료일시')}
              children={
                <LVDateTimePicker date={toDateTime} setDate={setToDateTime} />
              }
            />
            {showStats && (
              <>
                <LVFormOfContents
                  title={trMsg('MOBILE_000052', '주누적')}
                  children={
                    <Text>
                      {trMsg('MOBILE_000001', '총 {value1} 시간', {
                        value1: accumulatedHours?.NC_WEEK_HOUR || '0',
                      })}
                    </Text>
                  }
                />
                <LVFormOfContents
                  title={trMsg('MOBILE_000046', '월누적')}
                  children={
                    <Text>
                      {trMsg('MOBILE_000001', '총 {value1} 시간', {
                        value1: accumulatedHours?.NC_MONTH_HOUR || '0',
                      })}
                    </Text>
                  }
                />
              </>
            )}
            <LVFormOfContents
              title={trMsg('MOBILE_000556', '내용')}
              children={
                <Input
                  placeholder={trMsg(
                    'MOBILE_000341',
                    '시간외 근무 사유를 입력하세요. (최대 150자)',
                  )}
                  value={overtimeInfo?.REASON}
                  maxLength={150}
                  onChangeText={(p) => {
                    setOvertimeInfo({
                      ...overtimeInfo,
                      REASON: p,
                    });
                  }}
                  size='large'
                  style={{ backgroundColor: '#FFF' }}
                  textStyle={styles.multilineInput}
                  multiline={true}
                />
              }
            />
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
export default OVT010201;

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
