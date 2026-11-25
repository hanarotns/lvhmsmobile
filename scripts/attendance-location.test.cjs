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
function loadNearOffice(bindings) {
  const filename = path.join(root, 'src/screens/MyHome/MYH010101.tsx');
  const source = ts.createSourceFile(filename, fs.readFileSync(filename, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let initializer;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'getNearOfficeM') initializer = node.initializer;
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(initializer);
  const module = { exports: {} };
  new Function(...Object.keys(bindings), 'module', compile(`module.exports = ${initializer.getText(source)};`))(
    ...Object.values(bindings), module,
  );
  return module.exports;
}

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
