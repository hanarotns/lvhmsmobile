/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const nativePosition = { coords: { latitude: 31.2, longitude: 121.5 }, timestamp: 123456789 };
const attendancePosition = { lat: 31.2, lon: 121.5, timestamp: 123456789, provider: 'EXPO_LOCATION' };

function compile(source) {
  return ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;
}

function setup(overrides = {}) {
  const calls = [];
  const timers = new Map();
  let timerId = 0;
  const location = {
    Accuracy: { Balanced: 3 },
    getLastKnownPositionAsync: async () => { calls.push('cached'); return null; },
    getCurrentPositionAsync: async () => { calls.push('expo'); return nativePosition; },
    reverseGeocodeAsync: async () => [{ region: 'Shanghai', city: null, district: 'Pudong' }],
    ...overrides,
  };
  const geolocation = {
    setRNConfiguration: config => calls.push(config),
    getCurrentPosition: (resolve, _reject, options) => {
      calls.push({ fallback: options });
      resolve(nativePosition);
    },
  };
  const module = { exports: {} };
  const requireStub = name => {
    if (name === 'expo-location') return location;
    if (name === '@react-native-community/geolocation') return geolocation;
    throw new Error(`Unexpected module: ${name}`);
  };
  const source = fs.readFileSync(path.join(root, 'src/lib/attendanceLocation.ts'), 'utf8');
  new Function('require', 'module', 'exports', 'setTimeout', 'clearTimeout', 'console', compile(source))(
    requireStub, module, module.exports,
    (callback, ms) => { const id = ++timerId; timers.set(id, { callback, ms }); return id; },
    id => timers.delete(id),
    { warn: () => {} },
  );
  return {
    ...module.exports, calls, geolocation,
    expire(ms) {
      const pending = [...timers.entries()].filter(([, timer]) => timer.ms === ms);
      assert.ok(pending.length > 0, `No pending ${ms}ms timer`);
      for (const [id, timer] of pending) { timers.delete(id); timer.callback(); }
    },
  };
}

async function flush() {
  for (let i = 0; i < 12; i += 1) await Promise.resolve();
}

test('최근 Expo 위치가 있으면 현재 위치와 대체 API를 호출하지 않는다', async () => {
  const env = setup({ getLastKnownPositionAsync: async () => nativePosition });
  assert.deepEqual(await env.getAttendancePosition(), attendancePosition);
  assert.deepEqual(env.calls, []);
});

test('최근 위치가 없으면 Expo 현재 위치를 사용한다', async () => {
  const env = setup();
  assert.deepEqual(await env.getAttendancePosition(), attendancePosition);
  assert.deepEqual(env.calls, ['cached', 'expo']);
});

test('캐시 조회가 실패해도 Expo 현재 위치 조회를 시도한다', async () => {
  const env = setup({ getLastKnownPositionAsync: async () => { throw new Error('cache failed'); } });
  assert.equal((await env.getAttendancePosition()).provider, 'EXPO_LOCATION');
  assert.deepEqual(env.calls, ['expo']);
});

test('Expo 실패 시 GMS 대신 Android 기본 위치 API를 사용하고 출처를 기록한다', async () => {
  const env = setup({ getCurrentPositionAsync: async () => { throw new Error('GMS unavailable'); } });
  assert.deepEqual(await env.getAttendancePosition(), { ...attendancePosition, provider: 'RN_GEOLOCATION' });
  assert.equal(env.calls[1].locationProvider, 'android');
  assert.equal(env.calls[1].skipPermissionRequests, true);
  assert.deepEqual(env.calls[2], {
    fallback: { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
  });
});

test('Expo 캐시와 현재 위치가 응답하지 않아도 타임아웃 후 대체 API로 진행한다', async () => {
  let lateResolve;
  const env = setup({
    getLastKnownPositionAsync: () => new Promise(() => {}),
    getCurrentPositionAsync: () => new Promise(resolve => { lateResolve = resolve; }),
  });
  const pending = env.getAttendancePosition();
  await flush();
  env.expire(3000);
  await flush();
  env.expire(12000);
  const result = await pending;
  assert.equal(result.provider, 'RN_GEOLOCATION');
  lateResolve({ ...nativePosition, coords: { latitude: 37, longitude: 127 } });
  await flush();
  assert.deepEqual(result, { ...attendancePosition, provider: 'RN_GEOLOCATION' });
});

test('비콘 상태가 바뀌면 실패한 Expo 요청 뒤 대체 API를 시작하지 않는다', async () => {
  let active = true;
  const env = setup({ getCurrentPositionAsync: async () => { active = false; throw new Error('failed'); } });
  assert.equal(await env.getAttendancePosition(() => active), null);
  assert.deepEqual(env.calls, ['cached']);
});

test('유효하지 않은 Expo 좌표는 대체 API로 재조회한다', async () => {
  const env = setup({ getCurrentPositionAsync: async () => ({ ...nativePosition, coords: { latitude: NaN, longitude: 121 } }) });
  assert.equal((await env.getAttendancePosition()).provider, 'RN_GEOLOCATION');
});

test('대체 API도 실패하면 성공 위치를 만들지 않고 오류를 반환한다', async () => {
  const env = setup({ getCurrentPositionAsync: async () => { throw new Error('expo failed'); } });
  env.geolocation.getCurrentPosition = (_resolve, reject) => reject(new Error('native failed'));
  await assert.rejects(env.getAttendancePosition(), /native failed/);
});

test('대체 API가 응답하지 않아도 요청을 무한 대기하지 않는다', async () => {
  const env = setup({ getCurrentPositionAsync: async () => { throw new Error('expo failed'); } });
  env.geolocation.getCurrentPosition = () => {};
  const pending = env.getAttendancePosition();
  const rejection = assert.rejects(pending, /timed out/);
  await flush();
  env.expire(16000);
  await rejection;
});

test('주소 조회 성공 시 빈 지역명을 제외하고 합친다', async () => {
  const env = setup();
  assert.equal(await env.getAttendanceAddress(attendancePosition), 'Shanghai Pudong');
});

test('지오코더 부재와 빈 결과는 빈 주소로 처리한다', async () => {
  const missing = setup({ reverseGeocodeAsync: async () => { throw new Error('Could not find the Geocoder'); } });
  assert.equal(await missing.getAttendanceAddress(attendancePosition), '');
  const empty = setup({ reverseGeocodeAsync: async () => [] });
  assert.equal(await empty.getAttendanceAddress(attendancePosition), '');
});

test('주소 조회가 응답하지 않아도 3초 후 빈 주소로 계속한다', async () => {
  const env = setup({ reverseGeocodeAsync: () => new Promise(() => {}) });
  const pending = env.getAttendanceAddress(attendancePosition);
  await flush();
  env.expire(3000);
  assert.equal(await pending, '');
});

// 실제 화면 함수의 API 호출 경계를 검증한다. React 렌더링과 네이티브 장치는 실행하지 않는다.
function loadHomeFunction(functionName, bindings) {
  const filename = path.join(root, 'src/screens/MyHome/MYH010101.tsx');
  const source = ts.createSourceFile(filename, fs.readFileSync(filename, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let initializer;
  let dailyWorkerInitializer;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === functionName) initializer = node.initializer;
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'isDailyWorker') dailyWorkerInitializer = node.initializer;
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(initializer);
  const module = { exports: {} };
  const scope = { empInfo: {}, ...bindings };
  new Function(...Object.keys(scope), 'module', compile(`const isDailyWorker = ${dailyWorkerInitializer.getText(source)}; module.exports = ${initializer.getText(source)};`))(
    ...Object.values(scope), module,
  );
  return module.exports;
}

const loadNearOffice = bindings => loadHomeFunction('getNearOfficeM', bindings);

for (const provider of ['EXPO_LOCATION', 'RN_GEOLOCATION']) {
  test(`주소가 없어도 getMobileDistance 호출 payload에 ${provider}를 전달한다`, async () => {
    const env = setup({ reverseGeocodeAsync: async () => { throw new Error('no geocoder'); } });
    const payloads = [];
    const getNearOffice = loadNearOffice({
      position: { ...attendancePosition, provider },
      gpsAllowed: () => true,
      gpsEpochRef: { current: 1 },
      dayjs: () => ({ format: () => '20261125120000' }),
      getAttendanceAddress: env.getAttendanceAddress,
      setAdress: () => {},
      WLOAction: { getNearOfficeM: async payload => { payloads.push(payload); return { ET_STATUS: 'N' }; } },
      setOffsiteInfo: () => {},
      setNearestOffice: () => {},
      finishTrackerLoading: () => {},
      console: { error: error => assert.fail(String(error)) },
    });
    await getNearOffice();
    assert.deepEqual(payloads, [{
      WA_LAT: 31.2, WA_LON: 121.5, GPS_PROVIDER: provider,
      device: { date: '20261125120000', timestamp: 123456789 },
    }]);
  });
}

test('주소 조회 중 비콘이 감지되면 getMobileDistance를 호출하지 않는다', async () => {
  const epoch = { current: 1 };
  const getNearOffice = loadNearOffice({
    position: attendancePosition,
    gpsAllowed: () => true,
    gpsEpochRef: epoch,
    dayjs: () => ({ format: () => '20261125120000' }),
    getAttendanceAddress: async () => { epoch.current += 1; return ''; },
    finishTrackerLoading: () => {},
    WLOAction: { getNearOfficeM: () => assert.fail('Stale request must not reach the API') },
    console: { error: error => assert.fail(String(error)) },
  });
  await getNearOffice();
});

// 일용직 화면도 부모의 위치 상태를 사용하며 별도 BLE 스캔은 실행하지 않는다.
const dayBeacon = { uuid: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', major: 1, minor: 2, rssi: -60 };
const dayOffice = { ET_AREA_CODE: 'GPS-OFFICE', ET_AREA_NAME: 'GPS 근무지', ET_SEQ_NO: 3, ET_STATUS: 'Y', SAVE_TYPE: 'GPS' };

const dayAttendanceRecord = {
  MIN_WA_LOG_DATETIME: '20261126085200',
  MIN_WA_LOG_DATE: '20261126', MIN_WA_LOG_TIME: '0852', MIN_WAT_AREA_NAME: '진입 근무지',
  MAX_WA_LOG_DATETIME: '20261126180300',
  MAX_WA_LOG_DATE: '20261126', MAX_WA_LOG_TIME: '1803', MAX_WAT_AREA_NAME: '진출 근무지',
};

const ddrAttendanceRecord = {
  START_DATETIME: '2026-11-26 08:52:00',
  START_AREA_NAME: '출근 지점',
  END_DATETIME: '2026-11-26 18:03:00',
  END_AREA_NAME: '퇴근 지점',
};

const beaconOffice = {
  ET_AREA_CODE: 'BEACON-ID', ET_AREA_NAME: '비콘 사업장', ET_SEQ_NO: null,
  ET_STATUS: 'Y', SAVE_TYPE: 'BEACON-ID',
};

function renderDayAttendance(props, saveResult = { TYPE: 1 }, currentRecord = {}, fetchedRecord = dayAttendanceRecord) {
  const saves = [];
  const loading = [];
  const records = [];
  const recordApis = [];
  const effects = [];
  const storedRecords = [];
  const toasts = [];
  const React = require('react');
  const imports = {
    react: {
      ...React,
      useCallback: callback => callback,
      useState: () => [currentRecord, record => storedRecords.push(record)],
      useEffect: effect => effects.push(effect),
    },
    'react-native': { StyleSheet: { create: value => value }, View: 'View' },
    '@/src/components': { Icon: 'Icon', LVButton: 'LVButton', LVColors: {}, Text: 'Text' },
    '@/src/i18n': { trMsg: (_, fallback) => fallback, useLanguageVersion() {} },
    '@/src/lib': { Util: {
      isEmpty: value => !value || Object.keys(value).length === 0,
      toastMsg: (...args) => toasts.push(args),
    } },
    '@react-native-async-storage/async-storage': { getItem: async key => key },
    dayjs: require('dayjs'),
    'dayjs/locale/ko': {},
    './TodayAccessRecord': 'TodayAccessRecord',
    './Action': {
      getInfoM: async payload => {
        recordApis.push('getMobile2');
        records.push(payload);
        return fetchedRecord;
      },
    },
    '../WorkLog/Action': {
      saveM: async payload => { saves.push({ api: 'saveM', payload }); return saveResult; },
      saveBeaconM: async payload => { saves.push({ api: 'saveBeaconM', payload }); return saveResult; },
      getDailyWorkerAttendanceRecords: async payload => {
        recordApis.push('getDailyWorkerAttendanceRecords');
        records.push(payload);
        return fetchedRecord;
      },
    },
  };
  const source = fs.readFileSync(path.join(root, 'src/screens/MyHome/BeaconAttendanceScreen.tsx'), 'utf8');
  const module = { exports: {} };
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      esModuleInterop: true,
    },
  }).outputText;
  new Function('require', 'module', 'exports', compiled)(name => {
    assert.ok(name in imports, `Unexpected import: ${name}`);
    return imports[name];
  }, module, module.exports);
  const elements = [];
  function visit(node) {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== 'object') return;
    elements.push(node);
    visit(node.props?.children);
  }
  visit(module.exports.default({
    empInfo: { COMPANY_CODE: 'COMPANY', EMP_ID: 'EMPLOYEE' },
    setLoading: value => loading.push(value),
    matchedBeacon: null,
    beaconStatus: 'scanning',
    attendanceOffice: {},
    ...props,
  }));
  return {
    saves, loading, records, storedRecords, toasts, recordApis,
    mount: () => effects[0](),
    accessRecord: elements.find(node => node.type === 'TodayAccessRecord'),
    button: elements.find(node => node.type === 'LVButton'),
    buttons: elements.filter(node => node.type === 'LVButton'),
    radar: elements.find(node => node.type?.name === 'BeaconRadar'),
  };
}

test('일용직: 진입·진출 날짜와 시간을 HH:mm으로 표시하고 각 장소를 구분한다', () => {
  const { accessRecord } = renderDayAttendance({}, undefined, dayAttendanceRecord);
  assert.deepEqual(accessRecord.props.entry, { date: '2026-11-26', time: '08:52', centerName: '진입 근무지' });
  assert.deepEqual(accessRecord.props.exit, { date: '2026-11-26', time: '18:03', centerName: '진출 근무지' });
});

test('일용직: 진입만 있으면 진출은 기록 전으로 유지한다', () => {
  const { accessRecord } = renderDayAttendance({}, undefined, {
    MIN_WA_LOG_DATE: '20261126', MIN_WA_LOG_TIME: '0852', MIN_WAT_AREA_NAME: '진입 근무지',
    MAX_WA_LOG_DATE: null, MAX_WA_LOG_TIME: null, MAX_WAT_AREA_NAME: null,
  });
  assert.deepEqual(accessRecord.props.entry, { date: '2026-11-26', time: '08:52', centerName: '진입 근무지' });
  assert.equal(accessRecord.props.exit, undefined);
});

test('일용직: 기록이 없거나 날짜·시간이 불완전하면 기록 전으로 표시한다', () => {
  for (const record of [
    {},
    { MIN_WA_LOG_DATE: '20261126', MAX_WA_LOG_TIME: '1803' },
    { MIN_WA_LOG_DATE: '20260230', MIN_WA_LOG_TIME: '0852', MAX_WA_LOG_DATE: '20261126', MAX_WA_LOG_TIME: '2460' },
    { MIN_WA_LOG_DATE: '20261126', MIN_WA_LOG_TIME: '852', MAX_WA_LOG_DATE: '202611', MAX_WA_LOG_TIME: '1803' },
  ]) {
    const { accessRecord } = renderDayAttendance({}, undefined, record);
    assert.equal(accessRecord.props.entry, undefined);
    assert.equal(accessRecord.props.exit, undefined);
  }
});

test('일용직: 자정과 다음 날 진출 시간도 올바르게 표시한다', () => {
  const { accessRecord } = renderDayAttendance({}, undefined, {
    MIN_WA_LOG_DATE: '20261126', MIN_WA_LOG_TIME: '0000',
    MAX_WA_LOG_DATE: '20261127', MAX_WA_LOG_TIME: '0130', MAX_WAT_AREA_NAME: '진출 근무지',
  });
  assert.deepEqual(accessRecord.props.entry, { date: '2026-11-26', time: '00:00', centerName: '' });
  assert.deepEqual(accessRecord.props.exit, { date: '2026-11-27', time: '01:30', centerName: '진출 근무지' });
});

test('일용직: 비콘 저장 후 진출 기록이 추가되면 새 내역을 반영한다', async () => {
  const current = { ...dayAttendanceRecord, MAX_WA_LOG_DATETIME: null, MAX_WA_LOG_DATE: null, MAX_WA_LOG_TIME: null };
  const env = renderDayAttendance({ matchedBeacon: dayBeacon }, undefined, current);
  await env.button.props.onPress();
  assert.deepEqual(env.storedRecords, [dayAttendanceRecord]);
  assert.deepEqual(env.toasts, []);
  assert.deepEqual(env.loading, [true, false]);
});

test('일용직: 비콘 저장 후 MIN/MAX_WA_LOG_DATETIME이 그대로면 출입 미확인 메시지를 표시한다', async () => {
  const env = renderDayAttendance({ matchedBeacon: dayBeacon }, undefined, dayAttendanceRecord);
  await env.button.props.onPress();
  assert.deepEqual(env.storedRecords, []);
  assert.equal(env.toasts[0][0], '출입 가능한 비콘이 확인되지 않았습니다.');
  assert.deepEqual(env.loading, [true, false]);
});

for (const field of ['MIN_WA_LOG_DATETIME', 'MAX_WA_LOG_DATETIME']) {
  test(`일용직: 표시 시간이 같아도 ${field}이 바뀌면 새 기록을 반영한다`, async () => {
    const updated = { ...dayAttendanceRecord, [field]: dayAttendanceRecord[field].slice(0, -2) + '30' };
    const env = renderDayAttendance({ matchedBeacon: dayBeacon }, undefined, dayAttendanceRecord, updated);
    await env.button.props.onPress();
    assert.deepEqual(env.storedRecords, [updated]);
    assert.deepEqual(env.toasts, []);
    assert.deepEqual(env.loading, [true, false]);
  });
}

for (const locationStatus of ['BEACON', 'GPS', 'NONE']) {
  test(`일용직: ${locationStatus} 상태라도 위치 확인 중에는 출입을 허용하지 않는다`, () => {
    const { button, radar } = renderDayAttendance({ locationStatus, locationLoading: true });
    assert.equal(button.props.disabled, true);
    assert.equal(radar.props.tone, 'searching');
  });
}

test('일용직: 비콘 미감지 후 GPS 근무지가 확인되면 위치 표시와 출입 버튼을 전환한다', () => {
  const { button, radar } = renderDayAttendance({ locationStatus: 'GPS', locationLoading: false, attendanceOffice: dayOffice });
  assert.equal(button.props.disabled, false);
  assert.equal(radar.props.isGps, true);
  assert.equal(radar.props.tone, 'detected');
});

test('일용직: GPS에서 비콘이 다시 감지되면 비콘 표시로 전환한다', () => {
  const { button, radar } = renderDayAttendance({ locationStatus: 'BEACON', locationLoading: false, matchedBeacon: dayBeacon });
  assert.equal(button.props.disabled, false);
  assert.equal(radar.props.isGps, false);
  assert.equal(radar.props.tone, 'detected');
});

test('일용직: 비콘과 GPS 근무지가 모두 없으면 탐색 애니메이션을 유지하고 출입을 허용하지 않는다', () => {
  const { button, radar } = renderDayAttendance({ locationStatus: 'NONE', locationLoading: false });
  assert.equal(button.props.disabled, true);
  assert.equal(radar.props.tone, 'searching');
});

for (const beaconStatus of ['permission-denied', 'bluetooth-off', 'error']) {
  test(`일용직: 실제 비콘 오류(${beaconStatus})이고 GPS 근무지도 없으면 오류 표시를 유지한다`, () => {
    const { button, radar } = renderDayAttendance({
      beaconStatus, locationStatus: 'NONE', locationLoading: false,
    });
    assert.equal(button.props.disabled, true);
    assert.equal(radar.props.tone, 'problem');
  });

  test(`일용직: 비콘 오류(${beaconStatus})여도 GPS 근무지가 확인되면 출입할 수 있다`, () => {
    const { button, radar } = renderDayAttendance({
      beaconStatus, locationStatus: 'GPS', locationLoading: false, attendanceOffice: dayOffice,
    });
    assert.equal(button.props.disabled, false);
    assert.equal(radar.props.tone, 'detected');
    assert.equal(radar.props.isGps, true);
  });
}


test('일용직: 비콘 출입은 기존 saveBeaconM에 비콘 정보를 전송한다', async () => {
  const env = renderDayAttendance({
    locationStatus: 'BEACON', locationLoading: false, matchedBeacon: dayBeacon, attendanceOffice: dayOffice,
  });
  await env.button.props.onPress();
  assert.equal(env.saves.length, 1);
  assert.equal(env.saves[0].api, 'saveBeaconM');
  assert.equal(env.saves[0].payload[0].UUID, dayBeacon.uuid);
  assert.equal(env.saves[0].payload[0].MAJOR, 1);
  assert.equal(env.saves[0].payload[0].MINOR, 2);
  assert.deepEqual(env.loading, [true, false]);
  assert.equal(env.records.length, 1);
  assert.deepEqual(env.storedRecords[0], dayAttendanceRecord);
  assert.match(env.records[0].WORKING_DATE, /^\d{8}$/);
  assert.equal(env.saves[0].payload[0].WA_TYPE, '');
});

test('일용직: GPS 출입도 saveBeaconM에 확인된 근무지를 배열로 전송하고 최근 출입을 갱신한다', async () => {
  const env = renderDayAttendance({ locationStatus: 'GPS', locationLoading: false, attendanceOffice: dayOffice });
  await env.button.props.onPress();
  assert.equal(env.saves.length, 1);
  const { api, payload: rows } = env.saves[0];
  assert.equal(api, 'saveBeaconM');
  assert.ok(Array.isArray(rows));
  assert.equal(rows.length, 1);
  const [payload] = rows;
  assert.equal(payload.EMP_ID, 'EMPLOYEE');
  assert.equal(payload.WAT_AREA, dayOffice.ET_AREA_CODE);
  assert.equal(payload.WAT_AREA_NAME, dayOffice.ET_AREA_NAME);
  assert.equal(payload.WAT_AREA_SEQ, 3);
  assert.equal(payload.WAT_STATUS, 'Y');
  assert.equal(payload.SAVE_TYPE, 'APP');
  assert.equal(payload.WA_TYPE, '');
  assert.equal(payload.MOBILE_INFO, 'deviceInfo');
  assert.equal(payload.MOBILE_TOKEN, 'deviceId');
  assert.equal('UUID' in payload, false);
  assert.equal('MAJOR' in payload, false);
  assert.equal('MINOR' in payload, false);
  assert.deepEqual(env.loading, [true, false]);
  assert.equal(env.records.length, 1);
  assert.deepEqual(env.storedRecords[0], dayAttendanceRecord);
});

for (const props of [
  { locationStatus: 'GPS', locationLoading: true, attendanceOffice: dayOffice },
  { locationStatus: 'GPS', locationLoading: false, attendanceOffice: { ET_STATUS: 'N' } },
  { locationStatus: 'GPS', locationLoading: false },
  { locationStatus: 'NONE', locationLoading: false, attendanceOffice: dayOffice },
]) {
  test(`일용직: 미확정 위치로는 저장 API를 호출하지 않는다 (${JSON.stringify(props)})`, async () => {
    const env = renderDayAttendance(props);
    assert.equal(env.button.props.disabled, true);
    await env.button.props.onPress();
    assert.deepEqual(env.saves, []);
    assert.deepEqual(env.records, []);
  });
}

test('일용직: GPS 출입 저장 실패 시 최근 출입을 성공으로 갱신하지 않는다', async () => {
  const env = renderDayAttendance({
    locationStatus: 'GPS', locationLoading: false, attendanceOffice: dayOffice,
  }, { TYPE: -1 });
  await env.button.props.onPress();
  assert.equal(env.saves.length, 1);
  assert.equal(env.saves[0].api, 'saveBeaconM');
  assert.deepEqual(env.records, []);
  assert.deepEqual(env.storedRecords, []);
  assert.deepEqual(env.loading, [true, false]);
});

for (const employType of ['DAY', 'DDR']) {
  test(`${employType}: 일용직 홈을 표시하고 일반 출퇴근·노무 조회는 생략한다`, async () => {
    const bindings = { empInfo: { EMPLOY_TYPE: employType } };
    assert.equal(loadHomeFunction('getHomeViewType', bindings)(), 'DAYLABORER');
    await loadHomeFunction('getInfoM', bindings)();
    await loadHomeFunction('getLaborInfo', bindings)();
  });

  test(`${employType}: GPS 사업장은 조회하되 주소 변환은 생략한다`, async () => {
    const payloads = [];
    const getNearOffice = loadNearOffice({
      empInfo: { EMPLOY_TYPE: employType },
      position: attendancePosition,
      gpsAllowed: () => true,
      gpsEpochRef: { current: 1 },
      dayjs: require('dayjs'),
      getAttendanceAddress: () => assert.fail('일용직 주소 조회 금지'),
      setAdress: address => assert.equal(address, ''),
      WLOAction: { getNearOfficeM: async payload => { payloads.push(payload); return dayOffice; } },
      setOffsiteInfo() {}, setNearestOffice() {}, finishTrackerLoading() {},
    });
    await getNearOffice();
    assert.equal(payloads.length, 1);
  });
}

test('일반 사원은 일반 홈과 출퇴근 정보 조회를 유지한다', async () => {
  assert.equal(loadHomeFunction('getHomeViewType', { menuInfo: [], Util: { isEmpty: () => true }, refusal: {} })(), 'HOME');
  let queried = false;
  await loadHomeFunction('getInfoM', {
    dayjs: require('dayjs'),
    Action: { getInfoM: async () => { queried = true; return { WORK_CODE: 'WORK' }; } },
    setTodayInfo: info => assert.equal(info.WORK_CODE, 'WORK'),
  })();
  assert.equal(queried, true);
});

for (const location of [
  { locationStatus: 'BEACON', locationLoading: false, matchedBeacon: dayBeacon, attendanceOffice: beaconOffice },
  { locationStatus: 'GPS', locationLoading: false, attendanceOffice: dayOffice },
]) {
  for (const [index, type, title] of [[0, 'S', '출근하기'], [1, 'E', '퇴근하기']]) {
    test(`DDR: ${location.locationStatus} ${title}는 WA_TYPE=${type}로 저장하고 기록을 갱신한다`, async () => {
      const env = renderDayAttendance({ ...location, distinguishAttendance: true }, undefined, {}, ddrAttendanceRecord);
      assert.equal(env.buttons.length, 2);
      assert.equal(env.buttons[index].props.title, title);
      assert.equal(env.buttons[index].props.disabled, false);
      assert.equal(env.accessRecord.props.distinguishAttendance, true);
      await env.buttons[index].props.onPress();
      assert.equal(env.saves.length, 1);
      assert.equal(env.saves[0].api, 'saveM');
      const payload = env.saves[0].payload;
      assert.equal(Array.isArray(payload), false);
      assert.equal(payload.WA_TYPE, type);
      assert.equal(payload.EMP_ID, 'EMPLOYEE');
      assert.equal(payload.WA_GUBUN, 'GW');
      assert.equal(payload.FWH_TYPE, 'S');
      assert.equal(payload.MOBILE_INFO, 'deviceInfo');
      assert.equal(payload.MOBILE_TOKEN, 'deviceId');
      assert.equal(payload.WAT_AREA, location.attendanceOffice.ET_AREA_CODE);
      assert.equal(payload.WAT_AREA_NAME, location.attendanceOffice.ET_AREA_NAME);
      assert.equal(payload.WAT_AREA_SEQ, location.attendanceOffice.ET_SEQ_NO);
      assert.equal(payload.WAT_STATUS, 'Y');
      assert.equal(payload.SAVE_TYPE, location.attendanceOffice.SAVE_TYPE);
      assert.equal(payload.OOO_REASON, '');
      assert.equal('UUID' in payload, false);
      assert.deepEqual(env.recordApis, ['getMobile2']);
      assert.match(env.records[0].WORK_DATE, /^\d{8}$/);
      assert.equal(env.records[0].WA_GUBUN, 'GW');
      assert.deepEqual(env.storedRecords, [ddrAttendanceRecord]);
      assert.deepEqual(env.loading, [true, false]);
    });
  }
}

test('DDR: 최초 조회도 getMobile2를 사용한다', async () => {
  const env = renderDayAttendance({ distinguishAttendance: true }, undefined, {}, ddrAttendanceRecord);
  env.mount();
  await flush();
  assert.deepEqual(env.recordApis, ['getMobile2']);
  assert.match(env.records[0].WORK_DATE, /^\d{8}$/);
  assert.equal(env.records[0].WA_GUBUN, 'GW');
  assert.deepEqual(env.storedRecords, [ddrAttendanceRecord]);
});

test('DAY: 최초 조회는 getDailyWorkerAttendanceRecords를 유지한다', async () => {
  const env = renderDayAttendance({});
  env.mount();
  await flush();
  assert.deepEqual(env.recordApis, ['getDailyWorkerAttendanceRecords']);
  assert.match(env.records[0].WORKING_DATE, /^\d{8}$/);
});

test('DDR: 출퇴근 일시와 START_AREA_NAME·END_AREA_NAME을 각각 표시한다', () => {
  const { accessRecord } = renderDayAttendance({ distinguishAttendance: true }, undefined, ddrAttendanceRecord);
  assert.deepEqual(accessRecord.props.entry, { date: '2026-11-26', time: '08:52', centerName: '출근 지점' });
  assert.deepEqual(accessRecord.props.exit, { date: '2026-11-26', time: '18:03', centerName: '퇴근 지점' });
});

test('DDR: 출근만 있으면 퇴근은 기록 전으로 표시한다', () => {
  const { accessRecord } = renderDayAttendance({ distinguishAttendance: true }, undefined, {
    START_DATETIME: ddrAttendanceRecord.START_DATETIME,
    END_DATETIME: null,
  });
  assert.equal(accessRecord.props.entry.time, '08:52');
  assert.equal(accessRecord.props.exit, undefined);
});

test('DDR: 잘못된 출퇴근 일시와 DAY MIN/MAX 필드는 기록으로 표시하지 않는다', () => {
  for (const record of [{}, dayAttendanceRecord, { START_DATETIME: '2026-02-30 08:52:00', END_DATETIME: '2026-11-26 24:60:00' }]) {
    const { accessRecord } = renderDayAttendance({ distinguishAttendance: true }, undefined, record);
    assert.equal(accessRecord.props.entry, undefined);
    assert.equal(accessRecord.props.exit, undefined);
  }
});

test('DDR: 비콘 저장 후 기록이 같아도 DAY 전용 출입 미확인 오류를 표시하지 않는다', async () => {
  const env = renderDayAttendance({ distinguishAttendance: true, matchedBeacon: dayBeacon, attendanceOffice: beaconOffice }, undefined, ddrAttendanceRecord, ddrAttendanceRecord);
  await env.buttons[0].props.onPress();
  assert.deepEqual(env.toasts, []);
  assert.deepEqual(env.storedRecords, [ddrAttendanceRecord]);
});

for (const props of [
  { locationStatus: 'GPS', locationLoading: true, attendanceOffice: dayOffice },
  { locationStatus: 'GPS', locationLoading: false, attendanceOffice: { ET_STATUS: 'N' } },
  { locationStatus: 'NONE', locationLoading: false },
]) {
  test(`DDR: 위치 미확정 시 출근·퇴근 모두 저장하지 않는다 (${JSON.stringify(props)})`, async () => {
    const env = renderDayAttendance({ ...props, distinguishAttendance: true });
    for (const button of env.buttons) {
      assert.equal(button.props.disabled, true);
      await button.props.onPress();
    }
    assert.deepEqual(env.saves, []);
    assert.deepEqual(env.records, []);
  });
}

test('DDR: 저장 실패 시 출퇴근 기록을 갱신하지 않는다', async () => {
  const env = renderDayAttendance({ distinguishAttendance: true, matchedBeacon: dayBeacon }, { TYPE: -1 });
  await env.buttons[0].props.onPress();
  assert.deepEqual(env.records, []);
  assert.deepEqual(env.storedRecords, []);
  assert.deepEqual(env.loading, [true, false]);
});

test('DAY는 단일 진입/진출 버튼을 유지한다', () => {
  const env = renderDayAttendance({});
  assert.equal(env.buttons.length, 1);
  assert.equal(env.buttons[0].props.title, '진입/진출하기');
  assert.equal(env.accessRecord.props.distinguishAttendance, false);
});

test('기록 카드는 DAY의 진입·진출과 DDR의 출근·퇴근 라벨을 구분한다', () => {
  const React = require('react');
  const imports = {
    react: React,
    'react-native': { StyleSheet: { create: value => value }, View: 'View' },
    '@/src/components': { Icon: 'Icon', Text: 'Text' },
    '@/src/i18n': { trMsg: (_, fallback) => fallback, useLanguageVersion() {} },
  };
  const source = fs.readFileSync(path.join(root, 'src/screens/MyHome/TodayAccessRecord.tsx'), 'utf8');
  const module = { exports: {} };
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
  }).outputText;
  new Function('require', 'module', 'exports', compiled)(name => imports[name], module, module.exports);
  for (const [distinguishAttendance, expected] of [[false, ['진입', '진출']], [true, ['출근', '퇴근']]]) {
    const texts = [];
    function visit(node) {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!node || typeof node !== 'object') return;
      if (node.type === 'Text' && typeof node.props.children === 'string') texts.push(node.props.children);
      visit(node.props?.children);
    }
    visit(module.exports.default({ distinguishAttendance }));
    assert.deepEqual(texts, [expected[0], '기록 전', expected[1], '기록 전']);
  }
});
