import { trMsg, useLanguageVersion } from '@/src/i18n';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { Icon, LVButton, LVColors, Text } from '@/src/components';
import { Util } from '@/src/lib';

import type {
  BeaconScanStatus,
  MatchedBeacon,
} from '@/src/beacon/useBeaconScanner';
import dayjs from 'dayjs';
import 'dayjs/locale/ko';
import * as WLOAction from '../WorkLog/Action';
import TodayAccessRecord from './TodayAccessRecord';

/**
 * ============================================================================
 * Types
 * ============================================================================
 */

interface EmployeeInfo {
  COMPANY_CODE?: string;
  EMP_ID?: string;
  EMP_NAME_LC?: string;
}

interface DailyWorkerAttendanceRecord {
  MIN_WA_LOG_DATETIME?: string | null;
  MIN_WA_LOG_DATE?: string | null;
  MIN_WA_LOG_TIME?: string | null;
  MIN_WAT_AREA_NAME?: string | null;
  MAX_WA_LOG_DATETIME?: string | null;
  MAX_WA_LOG_DATE?: string | null;
  MAX_WA_LOG_TIME?: string | null;
  MAX_WAT_AREA_NAME?: string | null;
}

function toAccessRecord(
  date: string | null | undefined,
  time: string | null | undefined,
  centerName: string | null | undefined,
) {
  if (!date || !time || !/^\d{8}$/.test(date) || !/^\d{4}$/.test(time)) {
    return undefined;
  }

  const dateTime = dayjs(
    `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}T${time.slice(0, 2)}:${time.slice(2, 4)}:00`,
  );
  if (!dateTime.isValid() || dateTime.format('YYYYMMDDHHmm') !== date + time) {
    return undefined;
  }

  return {
    date: dateTime.format('YYYY-MM-DD'),
    time: dateTime.format('HH:mm'),
    centerName: centerName ?? '',
  };
}

interface BeaconAttendanceScreenProps {
  empInfo: EmployeeInfo;
  setLoading: (loading: boolean) => void;
  matchedBeacon: MatchedBeacon | null;
  beaconStatus: BeaconScanStatus;
  locationStatus: 'BEACON' | 'GPS' | 'NONE';
  locationLoading: boolean;
  attendanceOffice: {
    ET_AREA_CODE?: string;
    ET_AREA_NAME?: string;
    ET_SEQ_NO?: string | number | null;
    ET_STATUS?: string;
    SAVE_TYPE?: string;
  };
}

type Tone = 'searching' | 'detected' | 'problem';

/**
 * ============================================================================
 * Beacon Config
 * ============================================================================
 */

const TONE_COLOR: Record<
  Tone,
  {
    ring: string;
    fill: string;
    icon: string;
  }
> = {
  searching: {
    ring: '#D7DEE8',
    fill: '#EEF2F7',
    icon: '#8994A3',
  },

  detected: {
    ring: LVColors.primary,
    fill: LVColors.primary,
    icon: '#FFFFFF',
  },

  problem: {
    ring: LVColors.warning,
    fill: LVColors.warning,
    icon: '#FFFFFF',
  },
};

const TONE_ICON: Record<Tone, string> = {
  searching: 'bluetooth',
  detected: 'bluetooth-connect',
  problem: 'bluetooth-off',
};

/**
 * ============================================================================
 * Radar Size
 * ============================================================================
 */

const RING_OUTER = 210;
const RING_MID = 164;
const RING_INNER = 116;

/**
 * ============================================================================
 * Main Screen
 * ============================================================================
 */

const BeaconAttendanceScreen = ({
  empInfo,
  setLoading,
  matchedBeacon,
  beaconStatus,
  locationStatus,
  locationLoading,
  attendanceOffice,
}: BeaconAttendanceScreenProps) => {
  useLanguageVersion();
  const [currentRecord, setCurrentRecord] =
    useState<DailyWorkerAttendanceRecord>({});
  useEffect(() => {
    void mount();
  }, []);

  const mount = async () => {
    const payload = {
      WORKING_DATE: dayjs(new Date()).format('YYYYMMDD'),
    };
    const result = await WLOAction.getDailyWorkerAttendanceRecords(payload);
    setCurrentRecord(result ?? {});
  };

  // 위치 확인은 부모 화면에서 비콘 우선, 미감지 시 GPS 순서로 처리한다.
  const isDetected =
    !locationLoading &&
    (!!matchedBeacon ||
      (locationStatus === 'GPS' && attendanceOffice?.ET_STATUS === 'Y'));

  const handleSave = async () => {
    if (!isDetected) return;
    const deviceInfo = await AsyncStorage.getItem('deviceInfo');
    const deviceId = await AsyncStorage.getItem('deviceId');
    const commonInfo = {
      COMPANY_CODE: empInfo?.COMPANY_CODE,
      EMP_ID: empInfo?.EMP_ID,
      WA_LOG_DATETIME: dayjs(new Date()).format('YYYYMMDDHHmmss'),
      WA_LOG_DATE: dayjs(new Date()).format('YYYYMMDD'),
      WA_LOG_TIME: dayjs(new Date()).format('HHmm'),
      WA_GUBUN: 'GW', // GW(일반)으로 값고정 (나머지 미사용)
      WA_TYPE: '',
      FWH_TYPE: 'S', // 간주근로'A' 미사용으로 선택 일반/선택'S' 하드코딩
      MOBILE_INFO: deviceInfo,
      MOBILE_TOKEN: deviceId,
    };
    setLoading(true);
    try {
      const locationInfo = matchedBeacon
        ? {
            UUID: matchedBeacon.uuid,
            MAJOR: matchedBeacon.major,
            MINOR: matchedBeacon.minor,
          }
        : {
            WAT_AREA: attendanceOffice.ET_AREA_CODE,
            WAT_AREA_NAME: attendanceOffice.ET_AREA_NAME,
            WAT_AREA_SEQ: attendanceOffice.ET_SEQ_NO,
            WAT_STATUS: attendanceOffice.ET_STATUS,
            SAVE_TYPE: 'APP',
            OOO_REASON: '',
          };
      const saved = await WLOAction.saveBeaconM([
        { ...commonInfo, ...locationInfo },
      ]);
      if (saved?.TYPE === -1) return;
      const payload = {
        WORKING_DATE: dayjs(new Date()).format('YYYYMMDD'),
      };
      const result = await WLOAction.getDailyWorkerAttendanceRecords(payload);

      if (
        matchedBeacon &&
        !Util.isEmpty(currentRecord) &&
        !Util.isEmpty(result) &&
        currentRecord.MIN_WA_LOG_DATETIME === result.MIN_WA_LOG_DATETIME &&
        currentRecord.MAX_WA_LOG_DATETIME === result.MAX_WA_LOG_DATETIME
      ) {
        Util.toastMsg(
          trMsg('MOBILE_000461', '출입 가능한 비콘이 확인되지 않았습니다.'),
          'error',
        );
        return;
      }

      setCurrentRecord(result ?? {});
    } finally {
      setLoading(false);
    }
  };

  const hasBeaconError =
    beaconStatus === 'permission-denied' ||
    beaconStatus === 'bluetooth-off' ||
    beaconStatus === 'error';
  const tone: Tone = locationLoading
    ? 'searching'
    : isDetected
      ? 'detected'
      : hasBeaconError
        ? 'problem'
        : 'searching';

  return (
    <View style={styles.container}>
      {/* ================================================================
       * 보안 전자 출입증
       * ================================================================ */}

      <View style={styles.card}>
        <View style={styles.cardTitle}>
          <Text style={styles.cardTitleText}>
            {trMsg('MOBILE_000133', '보안 전자 출입증')}
          </Text>
        </View>

        {/* Beacon Radar */}

        <View style={styles.radarArea}>
          <BeaconRadar tone={tone} isGps={locationStatus === 'GPS'} />
        </View>

        {/* 출입 버튼 */}

        <LVButton
          disabled={!isDetected}
          title={trMsg('MOBILE_000146', '진입/진출하기')}
          onPress={handleSave}
          buttonStyle={{
            width: '85%',
          }}
        />
      </View>

      <TodayAccessRecord
        entry={toAccessRecord(
          currentRecord.MIN_WA_LOG_DATE,
          currentRecord.MIN_WA_LOG_TIME,
          currentRecord.MIN_WAT_AREA_NAME,
        )}
        exit={toAccessRecord(
          currentRecord.MAX_WA_LOG_DATE,
          currentRecord.MAX_WA_LOG_TIME,
          currentRecord.MAX_WAT_AREA_NAME,
        )}
      />
    </View>
  );
};

export default BeaconAttendanceScreen;

/**
 * ============================================================================
 * Beacon Radar
 * ============================================================================
 */

const BeaconRadar = ({ tone, isGps }: { tone: Tone; isGps: boolean }) => {
  const ring1 = useRef(new Animated.Value(0)).current;
  const ring2 = useRef(new Animated.Value(0)).current;

  const loopRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    loopRef.current?.stop();

    ring1.setValue(0);
    ring2.setValue(0);

    /**
     * 검색 중 상태에서만 pulse animation
     */
    if (tone !== 'searching') {
      return;
    }

    const makePulse = (value: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),

          Animated.timing(value, {
            toValue: 1,
            duration: 1800,
            useNativeDriver: true,
          }),

          Animated.timing(value, {
            toValue: 0,
            duration: 0,
            useNativeDriver: true,
          }),
        ]),
      );

    const loop = Animated.parallel([
      makePulse(ring1, 0),
      makePulse(ring2, 900),
    ]);

    loopRef.current = loop;

    loop.start();

    return () => {
      loop.stop();
    };
  }, [tone, ring1, ring2]);

  const colors = TONE_COLOR[tone];

  /**
   * Pulse Animation Style
   */
  const ringStyle = (value: Animated.Value) => ({
    opacity: value.interpolate({
      inputRange: [0, 1],
      outputRange: [0.5, 0],
    }),

    transform: [
      {
        scale: value.interpolate({
          inputRange: [0, 1],
          outputRange: [0.7, 1],
        }),
      },
    ],
  });

  return (
    <View style={styles.radarWrap}>
      {/* ================================================================
       * Searching
       * ================================================================ */}

      {tone === 'searching' ? (
        <>
          <Animated.View
            style={[
              styles.ring,
              {
                width: RING_OUTER,
                height: RING_OUTER,

                borderRadius: RING_OUTER / 2,

                borderColor: colors.ring,
              },

              ringStyle(ring2),
            ]}
          />

          <Animated.View
            style={[
              styles.ring,
              {
                width: RING_MID,
                height: RING_MID,

                borderRadius: RING_MID / 2,

                borderColor: colors.ring,
              },

              ringStyle(ring1),
            ]}
          />
        </>
      ) : (
        /* ==============================================================
         * Detected / Problem
         * ============================================================== */

        <>
          <View
            style={[
              styles.solidRing,
              {
                width: RING_OUTER,
                height: RING_OUTER,

                borderRadius: RING_OUTER / 2,

                backgroundColor: colors.fill,

                opacity: 0.1,
              },
            ]}
          />

          <View
            style={[
              styles.solidRing,
              {
                width: RING_MID,
                height: RING_MID,

                borderRadius: RING_MID / 2,

                backgroundColor: colors.fill,

                opacity: 0.2,
              },
            ]}
          />
        </>
      )}

      {/* ================================================================
       * Center Icon
       * ================================================================ */}

      <View
        style={[
          styles.innerCircle,
          {
            width: RING_INNER,
            height: RING_INNER,

            borderRadius: RING_INNER / 2,

            backgroundColor: colors.fill,
          },
        ]}
      >
        <Icon
          name={isGps ? 'map-marker' : TONE_ICON[tone]}
          size={42}
          color={colors.icon}
        />
      </View>
    </View>
  );
};

/**
 * ============================================================================
 * Styles
 * ============================================================================
 */

const styles = StyleSheet.create({
  /**
   * Screen
   */

  container: {
    flex: 1,

    width: '100%',

    paddingTop: 16,
    paddingBottom: 24,
  },

  /**
   * --------------------------------------------------------------------------
   * Electronic Pass Card
   * --------------------------------------------------------------------------
   */

  card: {
    marginHorizontal: 30,

    backgroundColor: '#FFFFFF',

    borderRadius: 24,

    paddingBottom: 24,

    alignItems: 'center',

    borderColor: '#EEF0F3',

    /**
     * iOS
     */
    shadowColor: '#101828',

    shadowOffset: {
      width: 0,
      height: 6,
    },

    shadowOpacity: 0.06,
    shadowRadius: 18,

    /**
     * Android
     */
    elevation: 3,
  },

  /**
   * Card Header
   */

  cardTitle: {
    width: '100%',

    paddingVertical: 20,

    alignItems: 'center',

    backgroundColor: '#27A7FFCC',

    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },

  cardTitleText: {
    fontSize: 20,

    fontWeight: '700',

    color: '#FFFFFF',
  },

  /**
   * --------------------------------------------------------------------------
   * Radar
   * --------------------------------------------------------------------------
   */

  radarArea: {
    width: '100%',

    alignItems: 'center',
    justifyContent: 'center',

    marginTop: 28,
    marginBottom: 28,
  },

  radarWrap: {
    width: RING_OUTER,
    height: RING_OUTER,

    alignItems: 'center',
    justifyContent: 'center',
  },

  ring: {
    position: 'absolute',

    borderWidth: 2,
    borderStyle: 'dashed',
  },

  solidRing: {
    position: 'absolute',
  },

  innerCircle: {
    alignItems: 'center',
    justifyContent: 'center',

    /**
     * iOS
     */
    shadowColor: '#000',

    shadowOffset: {
      width: 0,
      height: 4,
    },

    shadowOpacity: 0.05,
    shadowRadius: 8,

    /**
     * Android
     */
    elevation: 2,
  },
});
