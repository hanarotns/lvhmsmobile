import Geolocation from '@react-native-community/geolocation';
import * as Location from 'expo-location';

export type AttendancePosition = {
  lat: number;
  lon: number;
  timestamp: number;
  provider: 'EXPO_LOCATION' | 'RN_GEOLOCATION';
};

type NativePosition = {
  coords: { latitude: number; longitude: number };
  timestamp: number;
};

// Expo 요청이 끝나지 않아도 기본 위치 API로 넘어간다. 늦게 도착한 결과는 사용하지 않는다.
function withTimeout<T>(request: () => Promise<T>, timeout: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Location request timed out')), timeout);
    Promise.resolve()
      .then(request)
      .then(
        (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        (error) => {
          clearTimeout(timer);
          reject(error);
        },
      );
  });
}

function toPosition(
  position: NativePosition,
  provider: AttendancePosition['provider'],
): AttendancePosition {
  const { latitude: lat, longitude: lon } = position.coords;
  if (
    !Number.isFinite(lat) ||
    Math.abs(lat) > 90 ||
    !Number.isFinite(lon) ||
    Math.abs(lon) > 180 ||
    !Number.isFinite(position.timestamp)
  ) {
    throw new Error('Invalid location coordinates');
  }
  return { lat, lon, timestamp: position.timestamp, provider };
}

/** 위치 권한을 확인한 뒤 호출한다. 비콘 상태가 바뀌면 추가 요청을 생략한다. */
export async function getAttendancePosition(
  shouldContinue: () => boolean = () => true,
): Promise<AttendancePosition | null> {
  if (!shouldContinue()) return null;
  try {
    const cached = await withTimeout(
      () => Location.getLastKnownPositionAsync({ maxAge: 30000 }),
      3000,
    );
    if (cached) return toPosition(cached, 'EXPO_LOCATION');
  } catch (error) {
    console.warn('[HOME] Expo 마지막 위치 조회 실패:', error);
  }

  if (!shouldContinue()) return null;
  try {
    const current = await withTimeout(
      () => Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      12000,
    );
    return toPosition(current, 'EXPO_LOCATION');
  } catch (error) {
    console.warn('[HOME] Expo 현재 위치 조회 실패, 기본 위치 API로 전환:', error);
  }

  if (!shouldContinue()) return null;
  // Google Play services를 다시 선택하지 않도록 Android LocationManager를 명시한다.
  Geolocation.setRNConfiguration({
    skipPermissionRequests: true,
    authorizationLevel: 'whenInUse',
    enableBackgroundLocationUpdates: false,
    locationProvider: 'android',
  });
  const fallback = await withTimeout(
    () => new Promise<NativePosition>((resolve, reject) => {
      Geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 30000,
      });
    }),
    16000,
  );
  return toPosition(fallback, 'RN_GEOLOCATION');
}

/** 주소는 표시용이다. 지오코딩 실패/지연이 사무소 조회를 막지 않도록 한다. */
export async function getAttendanceAddress(position: AttendancePosition): Promise<string> {
  try {
    const addresses = await withTimeout(
      () => Location.reverseGeocodeAsync({ latitude: position.lat, longitude: position.lon }),
      3000,
    );
    return [addresses[0]?.region, addresses[0]?.city, addresses[0]?.district]
      .filter(Boolean)
      .join(' ');
  } catch (error) {
    console.warn('[HOME] 주소 변환 실패, 좌표로 사무소 조회 계속:', error);
    return '';
  }
}
