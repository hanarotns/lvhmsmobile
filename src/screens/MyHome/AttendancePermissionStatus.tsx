import { bleManager } from '@/src/beacon/bleManager';
import { ANDROID_BLUETOOTH_PERMISSIONS } from '@/src/beacon/permissions';
import { Icon } from '@/src/components';
import * as Location from 'expo-location';
import React, { useEffect, useState } from 'react';
import {
  AppState,
  PermissionsAndroid,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import { State } from 'react-native-ble-plx';

type Status =
  | 'on'
  | 'off'
  | 'allowed'
  | 'denied'
  | 'unavailable'
  | 'notApplicable'
  | 'unsupported';

async function getAndroidBluetoothPermission() {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 31) return;
  const permissions = await Promise.all(
    ANDROID_BLUETOOTH_PERMISSIONS.map((permission) =>
      PermissionsAndroid.check(permission),
    ),
  );
  return permissions.every(Boolean);
}

async function readStatuses(bluetoothEvent?: State) {
  const [bluetooth, locationServices, locationPermission, androidBluetooth] =
    await Promise.allSettled([
      bluetoothEvent ?? bleManager.state(),
      Location.hasServicesEnabledAsync(),
      Location.getForegroundPermissionsAsync(),
      getAndroidBluetoothPermission(),
    ]);

  const bluetoothState =
    bluetooth.status === 'fulfilled' ? bluetooth.value : undefined;
  const locationEnabled =
    locationServices.status === 'fulfilled'
      ? locationServices.value
      : undefined;
  const locationGranted =
    locationPermission.status === 'fulfilled'
      ? locationPermission.value.granted
      : undefined;
  const deviceBluetooth =
    bluetoothState === undefined
      ? 'unavailable'
      : bluetoothDeviceStatuses[bluetoothState];

  let appBluetooth: Status = 'unavailable';
  if (deviceBluetooth === 'unsupported') {
    appBluetooth = 'notApplicable';
  } else if (Platform.OS === 'android') {
    if (Number(Platform.Version) < 31) appBluetooth = 'notApplicable';
    else if (androidBluetooth.status === 'fulfilled') {
      appBluetooth = permissionStatus(androidBluetooth.value);
    }
  } else if (Platform.OS === 'ios') {
    if (bluetoothState === State.Unauthorized) appBluetooth = 'denied';
    if (deviceBluetooth === 'on' || deviceBluetooth === 'off')
      appBluetooth = 'allowed';
  }

  // iOS는 기기 위치 서비스가 꺼져 있을 때 앱의 기존 허용 상태도 denied로 반환한다.
  const appLocation =
    Platform.OS === 'ios' &&
    locationGranted === false &&
    locationEnabled !== true
      ? 'unavailable'
      : permissionStatus(locationGranted);

  return {
    deviceBluetooth,
    appBluetooth,
    deviceLocation:
      locationEnabled === undefined
        ? 'unavailable'
        : locationEnabled
          ? 'on'
          : 'off',
    appLocation,
  } as const;
}

const bluetoothDeviceStatuses = {
  [State.PoweredOn]: 'on',
  [State.PoweredOff]: 'off',
  [State.Unsupported]: 'unsupported',
  [State.Unauthorized]: 'unavailable',
  [State.Unknown]: 'unavailable',
  [State.Resetting]: 'unavailable',
} as const;

function permissionStatus(granted: boolean | undefined) {
  if (granted === undefined) return 'unavailable';
  return granted ? 'allowed' : 'denied';
}

function StatusIcon({
  icon,
  group,
  status,
}: {
  icon: 'bluetooth' | 'map-marker';
  group: 'device' | 'app';
  status: Status;
}) {
  const active = status === 'on' || status === 'allowed';
  const inactive = status === 'off' || status === 'denied';
  return (
    <View style={[styles.iconFrame, styles[group]]}>
      <Icon
        name={inactive ? `${icon}-off` : icon}
        size={20}
        color={active ? '#146344' : inactive ? '#9E3523' : '#64748B'}
      />
    </View>
  );
}

export default function AttendancePermissionStatus({
  isFocused,
}: {
  isFocused: boolean;
}) {
  const [statuses, setStatuses] =
    useState<Awaited<ReturnType<typeof readStatuses>>>();

  useEffect(() => {
    if (!isFocused) return;

    let requestId = 0;
    const refresh = async (bluetoothEvent?: State) => {
      const currentRequest = ++requestId;
      const nextStatuses = await readStatuses(bluetoothEvent);
      if (currentRequest === requestId) setStatuses(nextStatuses);
    };
    const appStateSubscription = AppState.addEventListener(
      'change',
      (state) => {
        if (state === 'active') void refresh();
      },
    );
    const focusSubscription =
      Platform.OS === 'android'
        ? AppState.addEventListener('focus', () => void refresh())
        : undefined;
    const bluetoothSubscription = bleManager.onStateChange(
      (state) => void refresh(state),
    );
    void refresh();

    return () => {
      requestId++;
      appStateSubscription.remove();
      focusSubscription?.remove();
      bluetoothSubscription.remove();
    };
  }, [isFocused]);

  if (!statuses) return null;

  const { deviceBluetooth, deviceLocation, appBluetooth, appLocation } =
    statuses;
  if (
    deviceBluetooth === 'on' &&
    deviceLocation === 'on' &&
    (appBluetooth === 'allowed' || appBluetooth === 'notApplicable') &&
    appLocation === 'allowed'
  ) {
    return null;
  }

  return (
    <View style={styles.row}>
      <View style={styles.iconPair}>
        <StatusIcon
          icon='bluetooth'
          group='device'
          status={deviceBluetooth}
        />
        <StatusIcon
          icon='map-marker'
          group='device'
          status={deviceLocation}
        />
      </View>
      <View style={styles.iconPair}>
        <StatusIcon
          icon='bluetooth'
          group='app'
          status={appBluetooth}
        />
        <StatusIcon
          icon='map-marker'
          group='app'
          status={appLocation}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    columnGap: 10,
    marginBottom: 6,
  },
  iconPair: { flexDirection: 'row', columnGap: 4 },
  iconFrame: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#738197',
  },
  device: { borderRadius: 14 },
  app: { borderRadius: 6, backgroundColor: '#E8EEF7' },
});
