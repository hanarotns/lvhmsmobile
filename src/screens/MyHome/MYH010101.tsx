import { getLanguage, trMsg, useLanguageVersion } from '@/src/i18n';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  AppStateStatus,
  Image,
  Linking,
  Platform,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';

import { useEmpStore } from '@/src/stores/empStore';
import { useLoginStore } from '@/src/stores/loginStore';
import { useMenuStore } from '@/src/stores/menuStore';
import { useSessionStore } from '@/src/stores/sessionStore';
import AsyncStorage from '@react-native-async-storage/async-storage';

import * as icon from '@/src/assets/images';
import { useBeaconScanner } from '@/src/beacon/useBeaconScanner';
import {
  Icon,
  KeyboardAwareScrollView,
  Layout,
  LVButton,
  LVColors,
  LVHeaderInfo,
  LVLoadingIndicator,
  LVModal,
  LVProfileImage,
  LVStyles,
  RefreshControl,
  SafeAreaView,
  Text,
  TopNavigationAction,
  withPreventDoubleClick,
} from '@/src/components';
import { Fetch, Util } from '@/src/lib';
import type { AttendancePosition } from '@/src/lib/attendanceLocation';
import {
  getAttendanceAddress,
  getAttendancePosition,
} from '@/src/lib/attendanceLocation';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { Input } from '@ui-kitten/components';
import dayjs from 'dayjs';
import 'dayjs/locale/en';
import 'dayjs/locale/ko';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Location from 'expo-location';
import * as WLOAction from '../WorkLog/Action';
import * as Action from './Action';
import AttendancePermissionStatus from './AttendancePermissionStatus';
import BeaconAttendanceScreen from './BeaconAttendanceScreen';
import LaborNoticeScreen from './LaborNoticeScreen';
import LaborNoticeScreenNEW from './LaborNoticeScreen_NEW';
import LocationStatusBar from './LocationStatusBar';
import SecondAuthScreen from './SecondAuthScreen';
dayjs.extend(customParseFormat);

const MYH010101 = ({ navigation }) => {
  useLanguageVersion();
  const dateLocale = getLanguage() === 'EN' ? 'en' : 'ko';
  const TopNavigationActionEx = withPreventDoubleClick(TopNavigationAction); // @@ 필요성 확인!
  const isFocused = useIsFocused();
  const movingScreen = useNavigation();
  const loginInfo = useLoginStore((state) => state.loginInfo);
  const setLoginInfo = useLoginStore((state) => state.setLoginInfo);
  const sessionInfo = useSessionStore((state) => state.sessionInfo);
  const setSessionInfo = useSessionStore((state) => state.setSessionInfo);
  const menuInfo = useMenuStore((state) => state.menuInfo);
  const setMenuInfo = useMenuStore((state) => state.setMenuInfo);
  const empInfo = useEmpStore((state) => state.empInfo);
  const setEmpInfo = useEmpStore((state) => state.setEmpInfo);
  const isDailyWorker = ['DAY', 'DDR'].includes(empInfo?.EMPLOY_TYPE);

  const [coverLoading, setCoverLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [todayInfo, setTodayInfo] = useState({});
  const [nearestOffice, setNearestOffice] = useState({});
  const [position, setPosition] = useState<AttendancePosition | null>(null);
  const [address, setAdress] = useState({});
  const [checkType, setCheckType] = useState('');
  const [isVisibleModal, setIsVisibleModal] = useState(false);
  const [isVisible30mModal, setIsVisible30mModal] = useState(false);
  const [laborNotice1, setLaborNotice1] = useState({});
  const [laborNotice1R, setLaborNotice1R] = useState({});
  const [laborNotice2, setLaborNotice2] = useState({});
  const [laborRefusal, setLaborRefusal] = useState({});
  const [isSecondAuthScreen, setIsSecondAuthScreen] = useState(false);
  const [offsiteInfo, setOffsiteInfo] = useState({});
  const [beaconList, setBeaconList] = useState<any[]>([]);
  const [beaconUuids, setBeaconUuids] = useState<string[]>([]);
  const [beaconLoading, setBeaconLoading] = useState(true);
  const {
    status: beaconStatus,
    matchedBeacon,
    startScan,
    stopScan,
  } = useBeaconScanner(beaconUuids);
  // 비콘 목록 조회 및 최초 스캔 유예 중에는 GPS 조회를 보류한다.
  const [beaconScanReady, setBeaconScanReady] = useState(false);
  const [trackerLoading, setTrackerLoading] = useState(true);
  const trackerLoadingRef = useRef(true);
  const finishTrackerLoading = () => {
    trackerLoadingRef.current = false;
    setTrackerLoading(false);
  };
  const beginTrackerLoading = () => {
    trackerLoadingRef.current = true;
    setTrackerLoading(true);
  };
  const registeredBeaconRef = useRef<any>(null);
  const beaconLoadingRef = useRef(true);
  const beaconScanReadyRef = useRef(false);
  const gpsRequestRef = useRef(false);
  const gpsEpochRef = useRef(0);
  const gpsAllowed = () =>
    !registeredBeaconRef.current &&
    !beaconLoadingRef.current &&
    beaconScanReadyRef.current;

  const loadBeaconList = async () => {
    beaconLoadingRef.current = true;
    setBeaconLoading(true);
    try {
      const result = await (WLOAction as any).getBeaconListM({
        COMPANY_CODE: empInfo?.COMPANY_CODE,
      });
      const list = Array.isArray(result) ? result : result?.data;
      if (!Array.isArray(list))
        throw new Error(trMsg('MOBILE_000528', '비콘 목록 응답 형식 오류'));
      setBeaconList(list);
      setBeaconUuids([
        ...new Set(
          list
            .map((item: any) =>
              String(item.UUID ?? '')
                .trim()
                .toLowerCase(),
            )
            .filter((uuid: string) =>
              /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(uuid),
            ),
        ),
      ]);
    } catch (e) {
      console.error('[HOME] 비콘 목록 조회 실패:', e);
      setBeaconList([]);
      setBeaconUuids([]);
    } finally {
      beaconLoadingRef.current = false;
      setBeaconLoading(false);
    }
  };

  useEffect(() => {
    if (!isFocused || !empInfo?.COMPANY_CODE) {
      stopScan();
      return;
    }
    void loadBeaconList();
    return () => stopScan();
  }, [isFocused, empInfo?.COMPANY_CODE]);

  useEffect(() => {
    if (isFocused && !beaconLoading && beaconUuids.length > 0) {
      void startScan();
    } else {
      stopScan();
    }
    return () => stopScan();
  }, [isFocused, beaconLoading, beaconUuids, startScan, stopScan]);

  const registeredBeacon =
    matchedBeacon &&
    beaconList.find(
      (item: any) =>
        String(item.UUID ?? '')
          .trim()
          .toLowerCase() ===
          String(matchedBeacon.uuid ?? '')
            .trim()
            .toLowerCase() &&
        Number(item.MAJOR) === Number(matchedBeacon.major) &&
        Number(item.MINOR) === Number(matchedBeacon.minor),
    );
  // 최신 스캔 결과를 비동기 콜백에서도 즉시 참조한다.
  registeredBeaconRef.current = registeredBeacon || null;
  const previousBeaconKeyRef = useRef('');
  const beaconKey = registeredBeacon
    ? `${registeredBeacon.UUID}:${registeredBeacon.MAJOR}:${registeredBeacon.MINOR}`
    : '';
  if (beaconKey !== previousBeaconKeyRef.current) {
    previousBeaconKeyRef.current = beaconKey;
    gpsEpochRef.current += 1;
  }

  useEffect(() => {
    setOffsiteInfo({
      WAT_AREA_NAME: registeredBeacon?.BEACON_NAME,
    });
    if (registeredBeacon && !beaconLoading) {
      finishTrackerLoading();
    }
  }, [beaconKey, beaconLoading]);

  useEffect(() => {
    beaconScanReadyRef.current = false;
    setBeaconScanReady(false);
    if (!isFocused || beaconLoading) return;
    if (beaconUuids.length === 0) {
      beaconScanReadyRef.current = true;
      setBeaconScanReady(true);
      return;
    }
    // 최초 스캔 결과를 기다린 뒤 비콘이 없을 때만 GPS를 허용
    const timer = setTimeout(() => {
      beaconScanReadyRef.current = true;
      setBeaconScanReady(true);
    }, 2500);
    return () => clearTimeout(timer);
  }, [isFocused, beaconLoading, beaconUuids]);

  // 비콘이 변경되거나 감지가 해제되면 이전 GPS 결과를 재사용하지 않는다.
  // 비콘 해제 후에는 아래 GPS effect가 새 위치를 조회한다.
  useEffect(() => {
    setNearestOffice({});
    setPosition(null);
  }, [beaconKey]);

  // 출퇴근 저장에 사용할 위치: 비콘 우선, 없으면 GPS.
  const attendanceOffice = registeredBeacon
    ? {
        ET_AREA_CODE: registeredBeacon.BEACON_ID,
        ET_AREA_NAME: registeredBeacon.BEACON_NAME,
        ET_SEQ_NO: null,
        ET_STATUS: 'Y',
        SAVE_TYPE: registeredBeacon.BEACON_ID,
      }
    : nearestOffice;

  console.log('## registeredBeacon.BEACON_NAME', registeredBeacon);

  const trackerStatus = registeredBeacon
    ? 'BEACON'
    : nearestOffice?.ET_STATUS === 'Y'
      ? 'GPS'
      : 'NONE';
  const trackerLocationName = registeredBeacon
    ? String(
        registeredBeacon.BEACON_NAME ?? trMsg('MOBILE_000527', '비콘 감지'),
      )
    : nearestOffice?.ET_STATUS === 'Y'
      ? String(nearestOffice?.ET_AREA_NAME ?? '')
      : typeof address === 'string' && address
        ? address
        : trMsg('MOBILE_000523', '근무지에서 벗어나 있어요.');

  const refreshTracker = () => {
    beginTrackerLoading();
    void loadBeaconList();
    // GPS는 비콘 우선 확인 후 아래 effect에서 필요할 때만 조회
  };

  // 화면 정의하기
  const notice1 = laborNotice1;
  const notice1R = laborNotice1R;
  const notice2 = laborNotice2;
  const refusal = laborRefusal;
  const getHomeViewType = () => {
    if (isDailyWorker) return 'DAYLABORER';
    const isCheckMenuPermi = menuInfo.some(
      (item) => item.CODE === 'MMLEA030101',
    );
    if (isCheckMenuPermi) {
      if (
        laborNotice1?.LABORREFUSAL_GUBUN === '1' &&
        laborNotice1?.LABOR_CHECK === 'N' &&
        laborNotice1?.REM_VC_QTY > 0
      )
        return 'NOTICE_1_NEW';
      if (
        laborNotice1R?.LABORREFUSAL_GUBUN === '1R' &&
        laborNotice1R?.LABOR_CHECK === 'N' &&
        laborNotice1R?.REM_VC_QTY > 0
      )
        return 'NOTICE_1_RE_NEW';
      if (
        laborNotice2?.LABORREFUSAL_GUBUN === '2' &&
        laborNotice2?.LABOR_CHECK === 'N' &&
        laborNotice2?.REM_VC_QTY > 0
      )
        return 'NOTICE_2_NEW';
    } else if (menuInfo.some((item) => item.CODE === 'MMLEA020101')) {
      if (notice1?.LABOR_CHECK === 'N' && notice1?.REM_VC_QTY > 0)
        return 'NOTICE_1';
      if (notice2?.LABOR_CHECK === 'N' && notice2?.REM_VC_QTY > 0)
        return 'NOTICE_2';
    }
    if (!Util.isEmpty(refusal) && Util.isEmpty(refusal.CONFIRM_DATE))
      return 'REFUSAL';
    return 'HOME';
  };
  const homeViewType = getHomeViewType();

  useEffect(() => {
    if (!isSecondAuthScreen) {
      mount();
    }
  }, [isSecondAuthScreen]);

  useEffect(() => {
    if (isSecondAuthScreen || !isFocused || isVisibleModal) return;
    if (!Util.isEmpty(empInfo) && gpsAllowed()) void getLatLon();
    const interval = setInterval(() => {
      if (gpsAllowed()) void getLatLon();
    }, 30000);

    return () => {
      clearInterval(interval);
    };
  }, [
    isSecondAuthScreen,
    isFocused,
    isVisibleModal,
    beaconScanReady,
    beaconKey,
  ]);

  // 환경설정 후 화면 돌아왔을 때 한 번 더 체크
  // @@ 앱권한 추가 시, 계속 호출해서 일단 제거
  const appState = useRef(AppState.currentState);
  useEffect(() => {
    const subscription = AppState.addEventListener(
      'change',
      async (nextAppState: AppStateStatus) => {
        // 설정 화면에서 앱으로 다시 돌아온 경우
        if (
          appState.current.match(/inactive|background/) &&
          nextAppState === 'active'
        ) {
          await checkLocationService();
        }

        appState.current = nextAppState;
      },
    );

    return () => {
      subscription.remove();
    };
  }, []);

  // 위치(position)가 세팅되면 그때 사무소 조회하기
  useEffect(() => {
    if (!Util.isEmpty(position) && gpsAllowed()) void getNearOfficeM();
  }, [position, beaconScanReady, registeredBeacon]);

  // 사원정보 저장 후, 나머지 정보도 확인.
  useEffect(() => {
    if (!Util.isEmpty(empInfo)) {
      getHome();
    }
  }, [empInfo]);

  const getHome = async () => {
    // QA서버 판별
    const fetchURL = await AsyncStorage.getItem('url');
    let isQa = fetchURL?.includes('qa') ?? false;

    // deviceId 등록 및 동일 여부 판별
    const deviceId = await AsyncStorage.getItem('deviceId');
    const isPassDeviceId = empInfo?.MOBILE_ID === deviceId;

    // 2차인증법인 확인
    const isPassCompany = empInfo?.SECOND_AUTH_YN === 'N';

    // testerId 확인
    const isTesterId = sessionInfo?.USER_ID === 'shpark93.ha'; // @@ 임시로 지정함.

    console.log('@@ isTesterId', isTesterId);

    if (!isQa && !isPassDeviceId && !isPassCompany && !isTesterId) {
      setIsSecondAuthScreen(true);
    } else {
      setCoverLoading(true);
      await getInfoM();
      await getLaborInfo();
      setIsSecondAuthScreen(false);
      setCoverLoading(false);
      // GPS는 비콘 스캔이 끝난 후 필요할 때만 조회한다.
      if (gpsAllowed()) {
        await getLatLon();
      }
    }
  };

  // 출퇴근 관련 모달 메시지 띄우기 여부
  useEffect(() => {
    if (checkType) {
      if (['S', 'E'].includes(checkType)) {
        if (attendanceOffice?.ET_STATUS === 'N') {
          setIsVisibleModal(true);
          return;
        } else {
          if (
            (checkType === 'S' && todayInfo?.START_DATETIME) ||
            (checkType === 'E' && todayInfo?.END_DATETIME)
          ) {
            setIsVisibleModal(true);
            return;
          }

          const now = dayjs(new Date());
          const onTime = todayInfo?.ON_TIME;
          const offTime = todayInfo?.OFF_TIME;
          const onTimeMin = dayjs(onTime, 'HHmm').add(-30, 'minutes');
          const onTimeMax = dayjs(onTime, 'HHmm').add(30, 'minutes');
          const offTimeMin = dayjs(offTime, 'HHmm').add(-30, 'minutes');
          const offTimeMax = dayjs(offTime, 'HHmm').add(30, 'minutes');
          if (
            (checkType === 'S' && (onTimeMin > now || onTimeMax < now)) ||
            (checkType === 'E' && (offTimeMin > now || offTimeMax < now))
          ) {
            setIsVisible30mModal(true);
            return;
          }
        }
      }
      if (['O'].includes(checkType)) {
        setIsVisibleModal(true);
        return;
      }
      handleSave();
    }
  }, [checkType]);

  const mount = async () => {
    setCoverLoading(true);
    await getEmpInfoM();
    setCoverLoading(false);
  };

  /**
   * 연차촉진 1,2차 / 노무수령거부 조회
   */
  const getLaborInfo = async () => {
    // 일용직은 연차촉진·노무수령거부 조회 대상에서 제외
    if (isDailyWorker) return;
    const payload = {
      S_COMPANY_CODE: empInfo?.COMPANY_CODE,
      S_EMP_ID: empInfo?.EMP_ID,
      S_TO_DATE: dayjs(new Date()).format('YYYYMMDD'),
    };
    const isCheckMenuPermi = menuInfo.some(
      (item) => item.CODE === 'MMLEA030101',
    );
    if (isCheckMenuPermi) {
      const res = await Action.getALPromotionInfo(payload);
      setLaborNotice1(res);
      setLaborNotice1R(res);
      setLaborNotice2(res);
    } else if (menuInfo.some((item) => item.CODE === 'MMLEA020101')) {
      const res1 = await Action.LaborRefusalNotice(payload);
      setLaborNotice1(res1?.[0]);
      if (Util.isEmpty(res1?.[0])) {
        const res2 = await Action.LaborRefusalNotice2(payload);
        setLaborNotice2(res2?.[0]);
      }
    }
    const res3 = await Action.LaborRefusal_get(payload);
    setLaborRefusal(res3?.[0]);
    if (Util.isEmpty(loginInfo)) {
    }
  };

  /**
   * 사원정보 조회
   */
  const getEmpInfoM = async () => {
    const deviceInfo = await AsyncStorage.getItem('deviceInfo');
    const payload = {
      COMPANY_CODE: sessionInfo?.COMPANY_CODE,
      EMP_ID: sessionInfo?.EMP_ID,
      DEVICE_INFO: deviceInfo,
    };
    const result = await Action.getEmpInfoM(payload);
    setEmpInfo(result);
  };

  /**
   * 출퇴근 정보 조회
   */
  const getInfoM = async () => {
    if (isDailyWorker) return;
    const payload = {
      WORK_DATE: dayjs(new Date()).format('YYYYMMDD'),
      WA_GUBUN: 'GW', // GW(일반)으로 값고정 (나머지 미사용)
    };
    const result = await Action.getInfoM(payload);
    setTodayInfo(result);
  };

  /**
   * 위경도 가져오기
   */
  const getLatLon = async () => {
    if (!gpsAllowed() || gpsRequestRef.current) return;
    gpsRequestRef.current = true;
    beginTrackerLoading();
    const epoch = gpsEpochRef.current;
    const isCurrentRequest = () =>
      gpsAllowed() && epoch === gpsEpochRef.current;
    try {
      if (!(await checkAboutLocation()) || !isCurrentRequest()) {
        finishTrackerLoading();
        return;
      }
      const latLon = await getAttendancePosition(isCurrentRequest);
      if (latLon && isCurrentRequest()) setPosition(latLon);
    } catch (e) {
      console.error('[HOME] GPS 조회 실패:', e);
      finishTrackerLoading();
    } finally {
      gpsRequestRef.current = false;
    }
  };

  /**
   * 위치 관련 체크 (기기, 앱권한)
   */
  const checkAboutLocation = async () => {
    try {
      const locationService = await checkLocationService();
      if (!locationService) {
        return false;
      }
      const locationPermission = await checkLoactionPermission();
      if (!locationPermission) {
        return false;
      }
      return true;
    } catch (e) {
      console.log('위치 조회 에러:', e);
      return false;
    }
  };

  /**
   * 기기 위치서비스 활성화 확인
   */
  const checkLocationService = async () => {
    const serviceEnabled = await Location.hasServicesEnabledAsync();

    console.log('위치 서비스 ON 여부:', serviceEnabled);

    if (!serviceEnabled) {
      if (Platform.OS === 'android') {
        Alert.alert(
          trMsg('MOBILE_000119', '위치 서비스'),
          trMsg('MOBILE_000222', '기기의 위치 서비스를 켜주세요.'),
          [
            {
              text: trMsg('MOBILE_000040', '설정으로 이동'),
              onPress: async () => {
                // Android 위치 서비스 설정 화면
                await IntentLauncher.startActivityAsync(
                  IntentLauncher.ActivityAction.LOCATION_SOURCE_SETTINGS,
                );
              },
            },
          ],
          { cancelable: false },
        );
      } else {
        Alert.alert(
          trMsg('MOBILE_000119', '위치 서비스'),
          trMsg(
            'MOBILE_000223',
            '기기의 위치 서비스를 켜주세요.\n\n설정 > 개인정보 보호 및 보안 > 위치 서비스에서 위치 서비스를 켜주세요.',
          ),
          [
            {
              text: trMsg('MOBILE_000040', '설정으로 이동'),
              onPress: async () => {
                // iOS 앱 설정 화면
                await Linking.openSettings();
              },
            },
          ],
        );
      }

      return false;
    }

    return true;
  };

  /**
   * 앱 위치권한 설정 확인
   */
  const checkLoactionPermission = async () => {
    const permission = await Location.requestForegroundPermissionsAsync();
    console.log('권한:', permission.status);

    if (permission.status !== 'granted') {
      Alert.alert(
        trMsg('MOBILE_000391', '위치 권한'),
        Platform.OS === 'ios'
          ? trMsg(
              'MOBILE_000463',
              '출퇴근 기능을 사용하려면 위치 권한이 필요합니다.\n\n설정 > 앱 > 위치에서 권한을 허용해주세요.',
            )
          : trMsg(
              'MOBILE_000462',
              '출퇴근 기능을 사용하려면 위치 권한이 필요합니다.',
            ),
        [
          {
            text: trMsg('MOBILE_000040', '설정으로 이동'),
            onPress: () => {
              Linking.openSettings();
            },
          },
        ],
        Platform.OS === 'android' ? { cancelable: false } : undefined,
      );

      return false;
    }

    return true;
  };

  /**
   * 가장 가까운 사무소 조회
   */
  const getNearOfficeM = async () => {
    if (!position || !gpsAllowed()) return;
    const epoch = gpsEpochRef.current;
    try {
      const payload = {
        WA_LAT: position.lat,
        WA_LON: position.lon,
        GPS_PROVIDER: position.provider,
        // 참고 데이터
        device: {
          date: dayjs(new Date()).format('YYYYMMDDHHmmss'),
          timestamp: position.timestamp,
        },
      };
      if (!gpsAllowed() || epoch !== gpsEpochRef.current) return;
      const tempAddress = isDailyWorker
        ? ''
        : await getAttendanceAddress(position);
      if (!gpsAllowed() || epoch !== gpsEpochRef.current) return;
      setAdress(tempAddress);
      const result = await WLOAction.getNearOfficeM(payload);
      if (!gpsAllowed() || epoch !== gpsEpochRef.current) return;
      setOffsiteInfo({
        WAT_AREA_NAME:
          result?.ET_STATUS === 'Y' ? result.ET_AREA_NAME : tempAddress,
      });
      setNearestOffice(result);
    } catch (e) {
      console.error('[HOME] 지점 조회 실패:', e);
    } finally {
      finishTrackerLoading();
    }
  };

  /**
   * 출퇴근 저장
   */
  const saveM = async (checkType: string) => {
    // 위치 재설정 중 저장 불가 체크로직 추가
    if (
      beaconLoading ||
      (!registeredBeacon && !beaconScanReady) ||
      Util.isEmpty(attendanceOffice)
    ) {
      Alert.alert(
        trMsg('MOBILE_000547', '알림'),
        trMsg(
          'MOBILE_000392',
          '위치 재설정 중입니다.\n잠시후 다시시도해주세요',
        ),
        [{ text: trMsg('MOBILE_000549', '확인') }],
      );
      return;
    }

    setLoading(true);
    const deviceInfo = await AsyncStorage.getItem('deviceInfo');
    const deviceId = await AsyncStorage.getItem('deviceId');
    const offsiteReason = offsiteInfo?.OOO_COMPANY
      ? `${offsiteInfo.OOO_COMPANY} / ${offsiteInfo.OOO_REASON}`
      : offsiteInfo?.OOO_REASON;
    const payload = {
      EMP_ID: empInfo?.EMP_ID,
      WA_LOG_DATETIME: dayjs(new Date()).format('YYYYMMDDHHmmss'),
      WA_LOG_DATE: dayjs(new Date()).format('YYYYMMDD'),
      WA_LOG_TIME: dayjs(new Date()).format('HHmm'),
      WA_GUBUN: 'GW', // GW(일반)으로 값고정 (나머지 미사용)
      WA_TYPE: checkType,
      FWH_TYPE: 'S', // 간주근로'A' 미사용으로 선택 일반/선택'S' 하드코딩
      WAT_AREA: attendanceOffice?.ET_AREA_CODE,
      WAT_AREA_NAME:
        checkType !== 'O'
          ? attendanceOffice?.ET_AREA_NAME
          : offsiteInfo?.WAT_AREA_NAME,
      WAT_AREA_SEQ: attendanceOffice?.ET_SEQ_NO,
      WAT_STATUS: attendanceOffice?.ET_STATUS,
      // 서버 saveM에서 SAVE_TYPE 필드를 수신하는지 확인 필요
      SAVE_TYPE: attendanceOffice?.SAVE_TYPE,
      MOBILE_INFO: deviceInfo,
      MOBILE_TOKEN: deviceId,
      // 외근인 경우만.
      OOO_REASON: checkType === 'O' ? offsiteReason : '',
    };
    const result = await WLOAction.saveM(payload);
    setLoading(false);
    // 사용자 알림 메시지
    // @@ 공통코드 가져와서 변경 적용.
    if (result.TYPE === 1) {
      let checkTypeNm = '';
      if (checkType === 'S') {
        checkTypeNm = trMsg('MOBILE_000649', '출근');
      } else if (checkType === 'E') {
        checkTypeNm = trMsg('MOBILE_000650', '퇴근');
      } else if (checkType === 'O') {
        checkTypeNm = trMsg('MOBILE_000653', '외근');
      }
      Util.toastMsg(
        trMsg('MOBILE_000167', '{value1} 기록되었습니다!', {
          value1: checkTypeNm,
        }),
      );
    }
    await getInfoM();
  };

  /**
   * 비즈니스 로직 확인용
   */
  const checkLogic = async () => {
    if (checkType === 'O') {
      if (attendanceOffice?.ET_STATUS === 'Y') {
        if (!(offsiteInfo?.WAT_AREA_NAME && offsiteInfo?.OOO_REASON)) {
          Util.toastMsg(
            trMsg('MOBILE_000129', '입력란을 모두 작성하세요.'),
            'info',
          );
          return false;
        }
      } else {
        if (
          !(
            offsiteInfo?.WAT_AREA_NAME &&
            offsiteInfo?.OOO_COMPANY &&
            offsiteInfo?.OOO_REASON
          )
        ) {
          Util.toastMsg(
            trMsg('MOBILE_000129', '입력란을 모두 작성하세요.'),
            'info',
          );
          return false;
        }
      }
    }
    return true;
  };

  /**
   * 출퇴근 저장 관련 모든 것!
   */
  const handleSave = async () => {
    const isCheck = await checkLogic();
    if (!isCheck) return;
    const currentCheckType = checkType;
    handleCloseModal();
    await saveM(currentCheckType);
  };

  const handleCloseModal = () => {
    setIsVisibleModal(false);
    setIsVisible30mModal(false);
    // 외근인 경우, 외근 정보 초기화
    if (checkType === 'O') {
      setOffsiteInfo({
        WAT_AREA_NAME:
          attendanceOffice?.ET_STATUS === 'Y'
            ? attendanceOffice?.ET_AREA_NAME
            : address,
      });
    }
    // 근태 타입 초기화
    setCheckType('');
  };

  const handleConfirmNotice1 = async () => {
    let isCheckMenuPermi = menuInfo.some((item) => item.CODE === 'MMLEA030101');
    if (isCheckMenuPermi) {
      await Action.saveLaborNew(laborNotice1);
      setLaborNotice1({});
      return movingScreen.navigate('LEA030101');
    }
    isCheckMenuPermi = menuInfo.some((item) => item.CODE === 'MMLEA020101');
    if (isCheckMenuPermi) {
      await Action.saveRefusalNotice(laborNotice1);
      setLaborNotice1({});
      return movingScreen.navigate('LEA020101');
    }
  };

  const handleConfirmNotice1R = async () => {
    let isCheckMenuPermi = menuInfo.some((item) => item.CODE === 'MMLEA030101');
    if (isCheckMenuPermi) {
      await Action.saveLaborNew(laborNotice1R);
      setLaborNotice1R({});
      return movingScreen.navigate('LEA030101');
    }
    isCheckMenuPermi = menuInfo.some((item) => item.CODE === 'MMLEA020101');
    if (isCheckMenuPermi) {
      await Action.saveRefusalNotice(laborNotice1R);
      setLaborNotice1R({});
      return movingScreen.navigate('LEA020101');
    }
  };

  const handleConfirmNotice2 = async () => {
    let isCheckMenuPermi = menuInfo.some((item) => item.CODE === 'MMLEA030101');
    if (isCheckMenuPermi) {
      await Action.saveLaborNew(laborNotice2);
      setLaborNotice2({});
      return movingScreen.navigate('LEA030101');
    }
    isCheckMenuPermi = menuInfo.some((item) => item.CODE === 'MMLEA020101');
    if (isCheckMenuPermi) {
      await Action.saveRefusalNotice(laborNotice2);
      setLaborNotice2({});
      return movingScreen.navigate('LEA020101');
    }
  };

  const handleConfirmRefusal = async () => {
    const payload = {
      P_COMPANY_CODE: refusal?.COMPANY_CODE,
      P_EMP_ID: refusal?.EMP_ID,
      P_VA_DATE: refusal?.PLAN_VA_DATE,
      P_JOB_NO: refusal?.PLAN_JOB_NO,
    };

    await Action.LaborRefusal_confirm(payload);
    setLaborRefusal([]);
  };

  const logout = async () => {
    Fetch.logout().then((result) => {
      if (result) {
        const message = trMsg(
          'MOBILE_000134',
          '정상적으로 로그아웃 되었습니다.',
        );
        setSessionInfo(null);
        setEmpInfo(null);
        Util.toastMsg(message);
      }
    });
  };

  const handleRefresh = () => {
    setRefreshing(true);
    setTimeout(() => {
      mount();
      setRefreshing(false);
    }, 1000);
  };

  const LayoutOfGreeting = (profileType?: string) => {
    const now = dayjs(new Date()).locale(dateLocale);
    const nowOfKo = now.format(trMsg('MOBILE_000546', 'MM월 DD일 ddd요일'));
    return (
      <View>
        <View style={LVStyles.row}>
          <View style={styles.greetingContent}>
            <AttendancePermissionStatus isFocused={isFocused} />
            {/* profileType === 'sec' 일용직 보안 출입을 의미 */}
            {profileType === 'sec' ? (
              <View>
                {!Util.isEmpty(empInfo?.VENDOR_NAME) && (
                  <Text style={styles.vendorName}>{empInfo?.VENDOR_NAME}</Text>
                )}
                <Text style={styles.greetingText}>
                  {trMsg('MOBILE_000073', '{value1}님\n안녕하세요.', {
                    value1: empInfo?.EMP_NAME_LC,
                  })}
                </Text>
              </View>
            ) : (
              <Text style={styles.greetingText}>
                {trMsg('MOBILE_000073', '{value1}님\n안녕하세요.', {
                  value1: empInfo?.EMP_NAME_LC,
                })}
              </Text>
            )}
          </View>
          {profileType === 'sec' ? (
            <View style={{ ...styles.profileImg, ...styles.securityIconBack }}>
              <Icon name='shield-check' size={50} color='#27A7FFCC' />
            </View>
          ) : (
            <LVProfileImage
              imgStyle={styles.profileImg}
              path={empInfo?.PICTURE_PATH}
            />
          )}
        </View>
        <View style={{ height: 12 }} />
        <Text style={styles.greetingSubText}>
          {getLanguage() !== 'EN' && `${trMsg('MOBILE_000376', '오늘은')} `}
          {nowOfKo}
        </Text>
        <View style={{ height: 12 }} />
      </View>
    );
  };

  const LayoutOfTracker = () => {
    return (
      <View>
        {trackerLoading ? (
          <View style={[styles.tracker, { justifyContent: 'center' }]}>
            <ActivityIndicator size='large' color='gray' />
          </View>
        ) : (
          <LocationStatusBar
            status={trackerStatus}
            locationName={trackerLocationName}
            onRefresh={refreshTracker}
          />
        )}
        <View style={{ height: 8 }} />
        <View style={styles.trackerBottomView}>
          <Text style={styles.trackerRightText}>
            {todayInfo?.WORK_CODE
              ? todayInfo?.ON_TIME
                ? trMsg('MOBILE_000430', '정규출퇴근 {value1}~{value2}', {
                    value1: Util.convertDateTime('', todayInfo?.ON_TIME),
                    value2: Util.convertDateTime('', todayInfo?.OFF_TIME),
                  })
                : trMsg('MOBILE_000645', '휴일')
              : // : `${todayInfo?.CHECK_NAME}` // @@ API 변경사항 있음. (백단 완료 후 재적용)
                trMsg(
                  'MOBILE_000431',
                  '정규출퇴근이 지정되지 않았습니다.\n인사팀에 문의하세요.',
                )}
          </Text>
        </View>
        <View style={{ height: 24 }} />
      </View>
    );
  };

  const LayoutOfCards = () => {
    return (
      <View style={LVStyles.row}>
        <View style={styles.cardArea}>
          <Card
            title={trMsg('MOBILE_000490', '휴가')}
            img={icon.img_annualleave}
            imgStyle={{ width: 30, height: 86 }}
            onPress={() => movingScreen.navigate('LEA010101')}
            touchable
          />
          <View style={{ height: 12 }} />
          <Card
            title={trMsg('MOBILE_000612', '시간외')}
            img={icon.img_overtime}
            imgStyle={{ width: 29, height: 40 }}
            onPress={() => movingScreen.navigate('OVT010101')}
            touchable
          />
          <View style={{ height: 12 }} />
          <Card
            title={trMsg('MOBILE_000561', '결재')}
            cardStyle={{
              minHeight: 191, // @@ 화면에 맞게 flex하게 늘어나는 방법 찾기
              backgroundColor: '#E5EBF3',
              flex: 1,
            }}
            img={icon.img_approval}
            imgStyle={{ width: 96, height: 52 }}
            onPress={() => movingScreen.navigate('APR010101')}
            touchable
          />
        </View>
        <View style={styles.cardArea}>
          <Card
            touchable={false}
            title={trMsg('MOBILE_000053', '캘린더')}
            onClick={() => movingScreen.navigate('WLO010101')}
            cardStyle={{ minHeight: 272, backgroundColor: '#AADDFF' }}
            moreView={icon.ico_arrow_right}
          >
            <LVButton
              title={trMsg('MOBILE_000459', '출근하기')}
              img={getLanguage() === 'EN' ? undefined : icon.ico_on}
              subtitle={todayInfo?.START_DATETIME?.substr(11) || '-'}
              buttonStyle={{ backgroundColor: '#EEF8FF', marginTop: 0 }}
              textStyle={styles.startBtnText}
              subTextStyle={{ color: '#1E2125' }}
              imgStyle={{ tintColor: '#27A7FF' }}
              onPress={() => setCheckType('S')}
            />
            <LVButton
              title={trMsg('MOBILE_000467', '퇴근하기')}
              img={getLanguage() === 'EN' ? undefined : icon.ico_off}
              subtitle={todayInfo?.END_DATETIME?.substr(11) || '-'}
              textStyle={styles.endBtnText}
              buttonStyle={{ backgroundColor: '#D5ECFF', marginTop: 8 }}
              imgStyle={{ tintColor: '#003282' }}
              onPress={() => setCheckType('E')}
            />
            <LVButton
              title={trMsg('MOBILE_000117', '외근등록')}
              img={getLanguage() === 'EN' ? undefined : icon.ico_out}
              subtitle={
                todayInfo?.OFFSITE_AREA_NAME?.length > 9
                  ? `${todayInfo?.OFFSITE_AREA_NAME?.slice(0, 9)}...`
                  : todayInfo?.OFFSITE_AREA_NAME || '-'
              }
              subTextStyle={{ fontsize: 14 }}
              textStyle={styles.offsiteBtnText}
              buttonStyle={{ backgroundColor: '#F7FCFF', marginTop: 8 }}
              imgStyle={{ tintColor: '#373747' }}
              onPress={() => setCheckType('O')}
            />
          </Card>
          <View style={{ height: 12 }} />
          <Card
            title={trMsg('MOBILE_000596', '급여')}
            cardStyle={{ minHeight: 110, flex: 1 }}
            img={icon.img_pay}
            imgStyle={{ width: 68, height: 40 }}
            onPress={() => {
              const isCheckMenuPermi = menuInfo.some(
                (item) => item.CODE === 'MMACC010101',
              );
              if (isCheckMenuPermi) {
                movingScreen.navigate('ACC010101');
              } else {
                Alert.alert(
                  trMsg('MOBILE_000547', '알림'),
                  trMsg('MOBILE_000014', '서비스 준비중입니다.'),
                  [{ text: trMsg('MOBILE_000549', '확인') }],
                );
              }
            }}
            touchable
          />
        </View>
      </View>
    );
  };

  const Card = (props: any) => {
    const {
      onPress,
      onClick,
      title,
      cardStyle,
      img,
      moreView,
      children,
      imgStyle,
      cover,
      touchable,
    } = props;
    const Container = touchable ? TouchableOpacity : View;
    return (
      <Container
        onPress={onPress}
        style={{
          ...styles.cardView,
          ...cardStyle,
        }}
      >
        {moreView ? (
          <TouchableOpacity onPress={onClick} style={styles.cardEntire}>
            <Text style={styles.cardTitle}>{title}</Text>
            <Image source={moreView} style={LVStyles.iconS} />
          </TouchableOpacity>
        ) : (
          <View style={styles.cardEntire}>
            <Text style={styles.cardTitle}>{title}</Text>
          </View>
        )}
        {img && (
          <Image
            source={img}
            style={{
              ...styles.cardImage,
              ...imgStyle,
            }}
          />
        )}
        {children}
        {cover && (
          <View style={styles.cardCover}>
            <Image source={icon.ico_build_circle} style={LVStyles.iconS} />
            <View style={{ height: 8 }} />
            <Text style={{ color: '#FFF' }}>Coming Soon</Text>
          </View>
        )}
      </Container>
    );
  };

  if (coverLoading) {
    return <LVLoadingIndicator />;
  }
  if (isSecondAuthScreen) {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={LVStyles.safeAreaView}>
        <SecondAuthScreen setIsSecondAuthScreen={setIsSecondAuthScreen} />
      </SafeAreaView>
    );
  }
  if (!isSecondAuthScreen) {
    return (
      <>
        <SafeAreaView style={{ flex: 1 }}>
          {/* 헤더 */}
          <Layout style={styles.header}>
            {sessionInfo?.COMPANY_CODE?.startsWith('LV') ? (
              <Image
                source={icon.ico_logo_logisvalley}
                style={[styles.logo, styles.logo_logisvalley]}
              />
            ) : (
              <Image source={icon.ico_logo_htns} style={styles.logo} />
            )}
            <LVHeaderInfo />
            {homeViewType !== 'DAYLABORER' ? (
              <TouchableOpacity
                onPress={() => movingScreen.navigate('ETC010101')}
              >
                <Image source={icon.ico_account} style={styles.accountIcon} />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                onPress={logout}
                style={{ ...styles.accountIcon, ...styles.menuButton }}
              >
                <Icon name='power-standby' color='#373747' />
              </TouchableOpacity>
            )}
          </Layout>
          {/* 본문 */}
          <Layout style={{ flex: 1 }}>
            <KeyboardAwareScrollView
              contentContainerStyle={{ flexGrow: 1 }}
              keyboardShouldPersistTaps='handled'
              enableOnAndroid
              extraScrollHeight={20}
              style={{ backgroundColor: '#F0F2F6', flex: 1 }}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={handleRefresh}
                />
              }
            >
              {homeViewType === 'NOTICE_1' && (
                <LaborNoticeScreen
                  type='annual'
                  data={notice1}
                  onConfirm={handleConfirmNotice1}
                />
              )}
              {homeViewType === 'NOTICE_2' && (
                <LaborNoticeScreen
                  type='annual'
                  data={notice2}
                  onConfirm={handleConfirmNotice2}
                />
              )}
              {homeViewType === 'NOTICE_1_NEW' && (
                <LaborNoticeScreenNEW
                  type='NOTICE_1'
                  data={notice1}
                  onConfirm={handleConfirmNotice1}
                />
              )}
              {homeViewType === 'NOTICE_1_RE_NEW' && (
                <LaborNoticeScreenNEW
                  type='NOTICE_1_RE'
                  data={notice1R}
                  onConfirm={handleConfirmNotice1R}
                />
              )}
              {homeViewType === 'NOTICE_2_NEW' && (
                <LaborNoticeScreenNEW
                  type='NOTICE_2'
                  data={notice2}
                  onConfirm={handleConfirmNotice2}
                />
              )}
              {homeViewType === 'REFUSAL' && (
                // 노무수령거부통지
                <LaborNoticeScreen
                  type='refusal'
                  data={refusal}
                  onConfirm={handleConfirmRefusal}
                />
              )}
              {homeViewType === 'DAYLABORER' && (
                <View style={styles.layout}>
                  {LayoutOfGreeting('sec')}
                  <BeaconAttendanceScreen
                    empInfo={empInfo}
                    distinguishAttendance={empInfo?.EMPLOY_TYPE === 'DDR'}
                    setLoading={setLoading}
                    matchedBeacon={registeredBeacon ? matchedBeacon : null}
                    beaconStatus={beaconStatus}
                    locationStatus={trackerStatus}
                    attendanceOffice={attendanceOffice}
                    locationLoading={
                      trackerLoading ||
                      beaconLoading ||
                      (!registeredBeacon && !beaconScanReady)
                    }
                  />
                </View>
              )}
              {homeViewType === 'HOME' && (
                <>
                  <View style={styles.layout}>
                    {LayoutOfGreeting()}
                    {LayoutOfTracker()}
                    <LayoutOfCards />
                  </View>
                  {isVisibleModal &&
                    ['S', 'E'].includes(checkType) &&
                    attendanceOffice?.ET_STATUS === 'N' && (
                      <LVModal
                        buttonText={trMsg('MOBILE_000568', '저장')}
                        title={trMsg('MOBILE_000547', '알림')}
                        titleIcon={icon.ico_warning}
                        contents={<ContentsOfNotInside checkType={checkType} />}
                        onVisible={handleCloseModal}
                        onOk={handleSave}
                      />
                    )}
                  {isVisibleModal &&
                    ((checkType === 'S' && todayInfo?.START_DATETIME) ||
                      (checkType === 'E' && todayInfo?.END_DATETIME)) && (
                      <LVModal
                        buttonText={trMsg('MOBILE_000568', '저장')}
                        title={trMsg('MOBILE_000547', '알림')}
                        titleIcon={icon.ico_warning}
                        contents={
                          <ContentsOfDuplicatedRecord checkType={checkType} />
                        }
                        onVisible={handleCloseModal}
                        onOk={handleSave}
                      />
                    )}
                  {isVisible30mModal && (
                    <LVModal
                      buttonText={trMsg('MOBILE_000568', '저장')}
                      title={trMsg('MOBILE_000547', '알림')}
                      titleIcon={icon.ico_warning}
                      contents={
                        <ContentsOfNotIn30m
                          checkType={checkType}
                          todayInfo={todayInfo}
                        />
                      }
                      onVisible={handleCloseModal}
                      onOk={handleSave}
                    />
                  )}
                  {isVisibleModal && checkType === 'O' && (
                    <LVModal
                      buttonText={trMsg('MOBILE_000568', '저장')}
                      title={trMsg('MOBILE_000117', '외근등록')}
                      titleIcon={icon.ico_out}
                      contents={
                        <ContentsOfOffsite
                          attendanceOffice={attendanceOffice}
                          offsiteInfo={offsiteInfo}
                          setOffsiteInfo={setOffsiteInfo}
                        />
                      }
                      onVisible={handleCloseModal}
                      onOk={handleSave}
                    />
                  )}
                </>
              )}
            </KeyboardAwareScrollView>
          </Layout>
        </SafeAreaView>
        {loading && <LVLoadingIndicator />}
      </>
    );
  }
};
export default MYH010101;

const ContentsOfOffsite = (props: any) => {
  useLanguageVersion();
  const { attendanceOffice, offsiteInfo, setOffsiteInfo } = props;
  return (
    <View>
      {Util.isEmpty(offsiteInfo?.WAT_AREA_NAME) ? (
        <Input
          placeholder={trMsg('MOBILE_000383', '외근 지역을 입력하세요.')}
          value={offsiteInfo?.WAT_AREA_NAME}
          onChangeText={(p) => {
            setOffsiteInfo({
              ...offsiteInfo,
              WAT_AREA_NAME: p,
            });
          }}
          size='large'
          style={{ backgroundColor: '#FFF' }}
          textStyle={{ color: '#373747' }}
        />
      ) : (
        <Input value={offsiteInfo?.WAT_AREA_NAME} disabled size='large' />
      )}
      {attendanceOffice?.ET_STATUS !== 'Y' && (
        <Input
          placeholder={trMsg('MOBILE_000382', '외근 업체명을 입력하세요.')}
          value={offsiteInfo?.OOO_COMPANY}
          onChangeText={(p) => {
            setOffsiteInfo({
              ...offsiteInfo,
              OOO_COMPANY: p,
            });
          }}
          size='large'
          style={{ backgroundColor: '#FFF', marginTop: 8 }}
          textStyle={{ color: '#373747' }}
        />
      )}
      <Input
        placeholder={trMsg('MOBILE_000381', '외근 내용을 입력하세요.')}
        value={offsiteInfo?.OOO_REASON}
        onChangeText={(p) => {
          setOffsiteInfo({
            ...offsiteInfo,
            OOO_REASON: p,
          });
        }}
        size='large'
        style={{ backgroundColor: '#FFF', marginTop: 8 }}
        textStyle={styles.multilineInput}
        multiline={true}
      />
    </View>
  );
};

const ContentsOfNotInside = (props: any) => {
  useLanguageVersion();
  const { checkType } = props;
  return (
    <View style={styles.modalEntire}>
      <Text style={styles.modalText}>
        {trMsg('MOBILE_000217', '근무지 반경에서 벗어나 있어요')}
      </Text>
      <View style={{ height: 8 }} />
      <Text style={styles.modalText}>
        {trMsg('MOBILE_000050', '저장하시겠어요?')}
      </Text>
      <View style={{ height: 24 }} />
      <Text style={styles.modalImportantText}>
        {trMsg('MOBILE_000173', '※ 반경 외 기록은 유효하지 않습니다')}
      </Text>
    </View>
  );
};

const ContentsOfDuplicatedRecord = (props: any) => {
  useLanguageVersion();
  const { checkType } = props;
  let checkTypeName = '';
  if (checkType === 'S') {
    checkTypeName = trMsg('MOBILE_000649', '출근');
  }
  if (checkType === 'E') {
    checkTypeName = trMsg('MOBILE_000650', '퇴근');
  }

  return (
    <View style={styles.modalEntire}>
      <Text style={styles.modalText}>
        {trMsg('MOBILE_000400', '이전에 저장된')} {checkTypeName}
        {trMsg('MOBILE_000224', '기록이 있어요')}
      </Text>
      <View style={{ height: 8 }} />
      <Text style={styles.modalText}>
        {trMsg('MOBILE_000050', '저장하시겠어요?')}
      </Text>
    </View>
  );
};

const ContentsOfNotIn30m = (props: any) => {
  useLanguageVersion();
  const { checkType, todayInfo } = props;
  let checkTypeName = '';
  let dateTime = '';
  if (checkType === 'S') {
    checkTypeName = trMsg('MOBILE_000649', '출근');
    dateTime = Util.convertDateTime('', todayInfo?.ON_TIME);
  }
  if (checkType === 'E') {
    checkTypeName = trMsg('MOBILE_000650', '퇴근');
    dateTime = Util.convertDateTime('', todayInfo?.OFF_TIME);
  }

  return (
    <View style={styles.modalEntire}>
      <Text style={styles.modalText}>
        {trMsg('MOBILE_000429', '정규')} {checkTypeName}
        {trMsg('MOBILE_000340', '시간과')}
        {`\n`}
        {trMsg('MOBILE_000188', '30분 이상 차이가 있어요.')}
      </Text>
      <View style={{ height: 8 }} />
      <Text style={{ ...styles.modalText, color: 'gray' }}>
        {trMsg('MOBILE_000172', '* 정규')} {checkTypeName}
        {trMsg('MOBILE_000339', '시간:')} {dateTime}
      </Text>
      <View style={{ height: 8 }} />
      <Text style={styles.modalText}>
        {trMsg('MOBILE_000050', '저장하시겠어요?')}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    ...LVStyles.row,
    marginVertical: 8,
    backgroundColor: 'transparent',
  },
  layout: {
    paddingVertical: 24,
    paddingHorizontal: 32,
  },
  greetingContent: {
    flex: 1,
    minWidth: 0,
    marginRight: 16,
  },
  profileImg: {
    width: 100,
    height: 100,
    borderRadius: 50,
    flexShrink: 0,
  },
  vendorName: {
    fontWeight: '700',
    fontSize: 20,
    lineHeight: 24,
  },
  greetingText: {
    fontWeight: '700',
    fontSize: 32,
    lineHeight: 40,
  },
  greetingSubText: {
    fontWeight: '600',
    fontSize: 20,
  },
  tracker: {
    height: 60,
    backgroundColor: '#424356',
    borderRadius: 30,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  trackerRightText: {
    fontWeight: '500',
    fontSize: 14,
    color: '#939DAA',
  },
  cardArea: { width: '48%' },
  modalEntire: {
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
  },
  modalText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#373747',
  },
  modalImportantText: {
    fontSize: 12,
    fontWeight: '700',
    color: LVColors.warning,
  },
  trackerBottomView: {
    ...LVStyles.row,
    justifyContent: 'flex-end',
    marginHorizontal: 16,
  },
  noLocatedIcon: {
    ...LVStyles.iconS,
    tintColor: '#FF9294',
  },
  noLocatedText: {
    color: '#FF9294',
    fontWeight: '700',
    fontSize: 16,
  },
  locatedIcon: {
    ...LVStyles.iconS,
    tintColor: '#14D46A',
  },
  locatedText: {
    fontWeight: '700',
    fontSize: 16,
    color: '#14D46A',
  },
  startBtnText: {
    color: '#27A7FF',
    fontWeight: '700',
    fontSize: 20,
    lineHeight: 24,
  },
  endBtnText: {
    color: '#003282',
    fontWeight: '700',
    fontSize: 20,
    lineHeight: 24,
  },
  offsiteBtnText: {
    color: '#373747',
    fontWeight: '700',
    fontSize: 16,
    lineHeight: 24,
  },
  cardEntire: {
    display: 'flex',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 8,
  },
  cardTitle: {
    padding: 8,
    fontWeight: '700',
    fontSize: 16,
    color: '#373747',
  },
  cardImage: {
    position: 'absolute',
    right: 12,
    bottom: 12,
  },
  cardCover: {
    borderRadius: 8,
    backgroundColor: '#323336BF',
    display: 'flex',
    flexDirection: 'column',
    position: 'absolute',
    zIndex: 999,
    justifyContent: 'center',
    alignItems: 'center',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  logo: {
    marginLeft: 32,
    marginTop: 8,
    width: 75,
    height: 16,
  },
  logo_logisvalley: {
    width: 111,
    height: 20,
  },
  accountIcon: {
    marginTop: 8,
    marginRight: 24,
    ...LVStyles.iconS,
  },
  cardView: {
    width: '100%',
    minHeight: 110,
    borderRadius: 8,
    backgroundColor: '#FFF',
    padding: 8,
  },
  multilineInput: {
    color: '#373747',
    minHeight: 100,
    textAlignVertical: 'top', // Android에서 상단 정렬
  },
  menuButton: {
    display: 'flex',
    flexDirection: 'row',
    marginVertical: 12,
    justifyContent: 'flex-start',
    alignItems: 'center',
  },
  menuText: {
    fontWeight: '600',
    fontSize: 16,
    marginLeft: 4,
  },
  floatingButton: {
    position: 'absolute',
    bottom: 0,
    right: 32,
  },
  securityIconBack: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#27A7FF17',
  },
});
