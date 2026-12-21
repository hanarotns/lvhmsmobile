import { trMsg, useLanguageVersion } from '@/src/i18n';
import React, { useEffect, useLayoutEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { useEmpStore } from '@/src/stores/empStore';
import { useLoginStore } from '@/src/stores/loginStore';
import { useRefreshStore } from '@/src/stores/refreshStore';
import { useSessionStore } from '@/src/stores/sessionStore';

import {
  LVApplicantInfo,
  LVApprLine,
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
import { Util } from '@/src/lib';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { Input } from '@ui-kitten/components';
import * as COMAction from '../Common/Action'; // API통신 (공통)
import { getApproverActions } from '../Common/approval';
import * as Action from './Action';

type RootStackParamList = {
  DetailScreen: undefined;
};
type DetailScreenRouteProp = RouteProp<RootStackParamList, 'DetailScreen'>;

const OVT010301 = ({ navigation }) => {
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

  const [dt, setDt] = useState({});
  const [accumulatedHours, setAccumulatedHours] = useState({});
  const [otHours, setOtHours] = useState({});
  const [refusalReason, setRefusalReason] = useState('');

  const [isVisibleModal, setIsVisibleModal] = useState(false);

  const ndType = dt?.ND_TYPE;
  const ndDate = dt?.ND_DATE; // 시작일자
  const startTime = dt?.START_TIME; // 시작시간
  const normalOffTime = dt?.NORMAL_OFF_TIME; // 정규퇴근시간
  const closingDate = dt?.CLOSING_DATE; // 종료일자
  const closingTime = dt?.CLOSING_TIME; // 종료일시

  const confirmNDSdate = dt?.CONFIRM_NDS_DATE;
  const confirmNDSTime = dt?.CONFIRM_NDS_TIME;
  const confrimNDEDate = dt?.CONFIRM_NDE_DATE;
  const confrimNDETime = dt?.CONFIRM_NDE_TIME;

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

  const detailTitle = route?.params?.RQ_TYPE_NAME
    ? trMsg('MOBILE_000027', '{value1} 상세', {
        value1: route?.params?.RQ_TYPE_NAME,
      })
    : '';

  useLayoutEffect(() => {
    if (detailTitle) {
      navigation.setOptions({
        title: detailTitle,
      });
    }
  }, [navigation, detailTitle]);

  useEffect(() => {
    mount();
  }, []);

  const mount = async () => {
    setLoading(true);
    const payload = {
      COMPANY_CODE: route?.params?.COMPANY_CODE || empInfo?.COMPANY_CODE,
      EMP_ID: route?.params?.RQ_EMP_ID || empInfo?.EMP_ID,
      ...route?.params,
    };
    let detail = {};
    if (
      !Util.isEmpty(route?.params?.CONFIRM_JOB_NO) ||
      route?.params?.JOB_NO.indexOf('NC') != -1
    ) {
      detail = await Action.getDetailM('nc', payload);
    } else {
      detail = await Action.getDetailM('nd', payload);
    }
    let hours1 = {};
    let hours2 = {};
    if (detail) {
      if (
        !Util.isEmpty(route?.params?.CONFIRM_JOB_NO) ||
        route?.params?.JOB_NO.indexOf('NC') != -1
      ) {
        hours1 = await Action.getAccumulatedHours('nc', detail);
        hours2 = await Action.calTime(detail);
        setOtHours(hours2);
      } else {
        hours1 = await Action.getAccumulatedHours('nd', detail);
      }
      setAccumulatedHours(hours1);
    }
    // API payload 용
    let apprLine = await Action.getApproval33(detail);

    const apprLineDisp = await COMAction.getApprLine({
      ...detail,
      JOB_NO: detail?.CONFIRM_JOB_NO || detail?.JOB_NO,
      APPROVAL_NO: detail?.CONFIRM_APPROVAL_NO || detail?.APPROVAL_NO,
    });
    const sortedApprLineDisp = [...apprLineDisp].sort(
      (a, b) => a.LINE_ID - b.LINE_ID,
    );
    // display 용
    setDt({
      ...route?.params,
      ...detail,
      APPR_LINE: apprLine,
      APPR_LINE_DISP: sortedApprLineDisp,
    });
    setLoading(false);
  };

  /**
   * 비즈니스 로직 확인용
   */
  const checkLogic = async () => {
    if (Util.isEmpty(refusalReason)) {
      Util.toastMsg(trMsg('MOBILE_000012', '반려사유를 입력하세요.'), 'info');
      return false;
    }
    return true;
  };

  // 상신자
  const handleRecall = async () => {
    const payload = {
      SS_COMPANY_CODE: empInfo?.COMPANY_CODE,
      JOB_NO: dt?.JOB_NO,
      CONFIRM_JOB_NO: dt?.CONFIRM_JOB_NO,
    };
    setLoading(true);
    let result = {};
    if (
      !Util.isEmpty(route?.params?.CONFIRM_JOB_NO) ||
      route?.params?.JOB_NO.indexOf('NC') != -1
    ) {
      result = await Action.recall('nc', payload);
    } else {
      result = await Action.recall('nd', payload);
    }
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

  const handleDelete = async () => {
    const payload = {
      COMPANY_CODE: empInfo?.COMPANY_CODE,
      JOB_NO: dt?.JOB_NO,
      APPROVAL_NO: dt?.APPROVAL_NO,
      CONFIRM_JOB_NO: dt?.CONFIRM_JOB_NO,
      CONFIRM_APPROVAL_NO: dt?.CONFIRM_APPROVAL_NO,
    };
    setLoading(true);
    let result = {};
    if (
      !Util.isEmpty(route?.params?.CONFIRM_JOB_NO) ||
      route?.params?.JOB_NO.indexOf('NC') != -1
    ) {
      result = await Action.deleteMobile('nc', payload);
    } else {
      result = await Action.deleteMobile('nd', payload);
    }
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

  const handleReApprove = async () => {
    let result = {};
    const payload = {
      ...dt,
      APPLY_WEEK_HOUR: String(
        accumulatedHours?.NC_WEEK_HOUR + otHours?.OVER_TIME,
      ),
      APPLY_MONTH_HOUR: String(
        accumulatedHours?.NC_MONTH_HOUR + otHours?.OVER_TIME,
      ),
      APPLY_HOUR_W: String(otHours?.OVER_TIME),
    };
    setLoading(true);
    if (
      !Util.isEmpty(route?.params?.CONFIRM_JOB_NO) ||
      route?.params?.JOB_NO.indexOf('NC') != -1
    ) {
      result = await Action.saveApproval('nc', payload, dt?.APPR_LINE);
    } else {
      result = await Action.saveApproval('nd', payload, dt?.APPR_LINE);
    }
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

  const handleCancelSchedule = async () => {
    setLoading(true);
    const result = await Action.cancelSchedule(dt);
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

  // 결재자
  const handleRecallForApprover = async () => {
    const payload1 = {
      SS_COMPANY_CODE: empInfo?.COMPANY_CODE,
      SS_EMP_ID: empInfo?.EMP_ID,
    };
    const payload2 = [dt];
    setLoading(true);
    let result = {};
    if (
      !Util.isEmpty(route?.params?.CONFIRM_JOB_NO) ||
      route?.params?.JOB_NO.indexOf('NC') != -1
    ) {
      result = await Action.recallForApprover('nc', payload1, payload2);
    } else {
      result = await Action.recallForApprover('nd', payload1, payload2);
    }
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

  const handleRefusalForApprover = async () => {
    const isCheck = await checkLogic();
    if (!isCheck) {
      return;
    }

    const payload1 = {
      SS_COMPANY_CODE: empInfo?.COMPANY_CODE,
      SS_EMP_ID: empInfo?.EMP_ID,
    };
    const payload2 = [{ ...dt, CANCEL_REMARKS: refusalReason }];
    setLoading(true);
    let result = {};
    if (
      !Util.isEmpty(route?.params?.CONFIRM_JOB_NO) ||
      route?.params?.JOB_NO.indexOf('NC') != -1
    ) {
      result = await Action.refusalForApprover('nc', payload1, payload2);
    } else {
      result = await Action.refusalForApprover('nd', payload1, payload2);
    }
    setLeaveRefresh(true);
    setLoading(false);
    // 모달 닫기
    if (result.TYPE === 1) {
      setConfirming(true);
      setTimeout(() => {
        setIsVisibleModal(false);
        setConfirming(false);
        movingScreen.goBack();
      }, 1200);
    }
  };

  const handleApproveForApprover = async () => {
    const payload1 = {
      SS_COMPANY_CODE: empInfo?.COMPANY_CODE,
      SS_EMP_ID: empInfo?.EMP_ID,
    };
    const payload2 = [dt];
    setLoading(true);
    let result = {};
    if (
      !Util.isEmpty(route?.params?.CONFIRM_JOB_NO) ||
      route?.params?.JOB_NO.indexOf('NC') != -1
    ) {
      result = await Action.approveForApprover('nc', payload1, payload2);
    } else {
      result = await Action.approveForApprover('nd', payload1, payload2);
    }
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

  const handleCloseRefusalModal = () => {
    setIsVisibleModal(false);
    setRefusalReason('');
  };

  const handleRefresh = () => {
    setRefreshing(true);
    setTimeout(() => {
      mount();
      setRefreshing(false);
    }, 1000);
  };

  const { isNextApprover, canRecallForApprover } = getApproverActions(
    dt?.APPR_LINE_DISP,
    empInfo?.EMP_ID,
  );
  const showStats =
    empInfo?.OT_TOT_TIME_DISP_YN === 'Y' ||
    Boolean(dt?.EMP_ID && empInfo?.EMP_ID && dt?.EMP_ID !== empInfo?.EMP_ID);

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
              title={trMsg('MOBILE_000562', '신청자정보')}
              children={
                <>
                  {!Util.isEmpty(dt) && (
                    <LVApplicantInfo
                      imageUrl={dt?.PICTURE_PATH}
                      info={
                        !Util.isEmpty(dt?.DEPT_NAME)
                          ? `[${dt?.DEPT_NAME}] ${dt?.EMP_NAME}`
                          : `[${dt?.RQ_DEPT_NAME}] ${dt?.RQ_EMP_NAME}`
                      }
                    />
                  )}
                </>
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
            {!Util.isEmpty(dt?.CONFIRM_JOB_NO) && (
              <LVFormOfContents
                title={trMsg('MOBILE_000480', '확정번호')}
                children={
                  <View style={[LVStyles.row, { flex: 1 }]}>
                    <Text style={{ fontWeight: '500' }}>
                      {dt?.CONFIRM_JOB_NO}
                    </Text>
                    <LVChip
                      category='apprStatus'
                      title={dt?.CONFIRM_P_STATUS_NAME}
                      code={dt?.CONFIRM_P_STATUS}
                    />
                  </View>
                }
              />
            )}
            {!Util.isEmpty(dt?.CONFIRM_JOB_NO) && (
              <LVFormOfContents
                title={trMsg('MOBILE_000481', '확정시간')}
                children={
                  <View>
                    <View style={styles.dateTimevIew}>
                      <Text style={{ fontWeight: '700' }}>
                        {confirmSDateTime} ~ {confirmEDateTime}
                      </Text>
                    </View>
                    <View style={styles.totalTimeView}>
                      <Text style={styles.totalTimeText}>
                        {dt?.NC_HOUR
                          ? trMsg('MOBILE_000001', '총 {value1} 시간', {
                              value1: dt?.NC_HOUR,
                            })
                          : `-`}
                      </Text>
                      {!Util.isEmpty(dt?.NC_CHANGE_REASON) && (
                        <View style={LVStyles.row}>
                          <View style={styles.changeReasonView}>
                            <Text style={styles.changeResonText}>
                              {trMsg('MOBILE_000334', '수정됨')}
                            </Text>
                          </View>
                          <View style={{ width: 8 }} />
                          <Text>{dt?.NC_CHANGE_REASON}</Text>
                        </View>
                      )}
                    </View>
                  </View>
                }
              />
            )}
            <LVFormOfContents
              title={trMsg('MOBILE_000009', '종류')}
              children={
                <LVChip
                  category='type'
                  content={dt?.ND_TYPE_NM || dt?.ND_TYPE_NAME}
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
              title={trMsg('MOBILE_000550', '결재선')}
              children={
                <View style={LVStyles.row}>
                  {!Util.isEmpty(dt?.APPR_LINE_DISP) ? (
                    <View style={styles.apprLineView}>
                      <LVApprLine
                        data={dt?.APPR_LINE_DISP}
                        mainColor='#ABBACD'
                      />
                    </View>
                  ) : (
                    <></>
                  )}
                </View>
              }
            />
          </View>
        </ScrollView>
        {dt?.EMP_ID &&
          (dt?.CONFIRM_JOB_NO
            ? dt?.CONFIRM_P_STATUS !== 'A'
            : dt?.AP_STATUS !== 'A') &&
          dt?.EMP_ID === empInfo?.EMP_ID && (
            // 상신자 사용
            <View style={LVStyles.bottomButtonView}>
              {(dt?.CONFIRM_JOB_NO
                ? dt?.CONFIRM_P_STATUS === 'S'
                : dt?.AP_STATUS === 'S') && (
                <LVButton
                  title={trMsg('MOBILE_000555', '회수')}
                  onPress={handleRecall}
                  buttonStyle={LVStyles.whiteBgButton}
                  textStyle={LVStyles.whiteBgButtonText}
                />
              )}
              {(dt?.CONFIRM_JOB_NO
                ? dt?.CONFIRM_P_STATUS === 'W'
                : dt?.AP_STATUS === 'W') && (
                <LVButton
                  title={trMsg('MOBILE_000557', '삭제')}
                  onPress={handleDelete}
                  buttonStyle={LVStyles.grayBgButton}
                />
              )}
              {(dt?.CONFIRM_JOB_NO
                ? dt?.CONFIRM_P_STATUS === 'W'
                : dt?.AP_STATUS === 'W') && (
                <LVButton
                  title={trMsg('MOBILE_000558', '상신')}
                  onPress={handleReApprove}
                  buttonStyle={LVStyles.defaultButton}
                />
              )}
            </View>
          )}
        {dt?.EMP_ID && dt?.EMP_ID === empInfo?.EMP_ID && (
          <View style={LVStyles.bottomButtonView}>
            {Util.isEmpty(dt?.CONFIRM_JOB_NO) && dt?.AP_STATUS === 'A' && (
              <LVButton
                title={trMsg('MOBILE_000374', '예정취소')}
                onPress={() => {
                  Alert.alert(
                    trMsg('MOBILE_000138', '주의'),
                    trMsg(
                      'MOBILE_000362',
                      `연장예정 취소 후, 해당일자는 재신청 불가합니다.\n취소하시겠습니까?`,
                    ),
                    [
                      {
                        text: trMsg('MOBILE_000005', '아니오'),
                      },
                      {
                        text: trMsg('MOBILE_000006', '예'),
                        onPress: () => {
                          handleCancelSchedule();
                        },
                      },
                    ],
                  );
                }}
                buttonStyle={LVStyles.defaultButton}
              />
            )}
          </View>
        )}
        {dt?.EMP_ID &&
          (dt?.CONFIRM_JOB_NO
            ? dt?.CONFIRM_P_STATUS !== 'A'
            : dt?.AP_STATUS !== 'A') &&
          dt?.EMP_ID !== empInfo?.EMP_ID &&
          (isNextApprover || canRecallForApprover) && (
            // 결재자 사용
            <View style={LVStyles.bottomButtonView}>
              {canRecallForApprover && (
                <LVButton
                  title={trMsg('MOBILE_000555', '회수')}
                  onPress={handleRecallForApprover}
                  buttonStyle={LVStyles.whiteBgButton}
                  textStyle={LVStyles.whiteBgButtonText}
                />
              )}
              {isNextApprover && (
                <LVButton
                  title={trMsg('MOBILE_000551', '반려')}
                  onPress={() => {
                    setIsVisibleModal(true);
                  }}
                  buttonStyle={LVStyles.grayBgButton}
                />
              )}
              {isNextApprover && (
                <LVButton
                  title={trMsg('MOBILE_000561', '결재')}
                  onPress={handleApproveForApprover}
                  buttonStyle={LVStyles.defaultButton}
                />
              )}
            </View>
          )}
      </View>
      {isVisibleModal && (
        <LVModal
          title={trMsg('MOBILE_000551', '반려')}
          contents={
            <ContentsOfRefusal
              refusalReason={refusalReason}
              setRefusalReason={setRefusalReason}
            />
          }
          onVisible={handleCloseRefusalModal}
          onOk={handleRefusalForApprover}
        />
      )}
      {loading && <LVLoadingIndicator />}
      {confirming && <LVConfirmIndicator />}
    </SafeAreaView>
  );
};
export default OVT010301;

const ContentsOfRefusal = (props: any) => {
  useLanguageVersion();
  const { refusalReason, setRefusalReason } = props;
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
