/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { create } = require('zustand');

function load(file, imports, globals = {}) {
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React, esModuleInterop: true },
  }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', ...Object.keys(globals), compiled)(name => {
    assert.ok(name in imports, `Unexpected import: ${name}`);
    return imports[name];
  }, module, module.exports, ...Object.values(globals));
  return module.exports;
}

const user = { USER_ID: 'alice', COMPANY_CODE: 'TEST' };
const validBody = { TYPE: 0, data: { session: user } };
const response = (status = 200, body = validBody) => ({
  status, async json() { if (body instanceof Error) throw body; return body; },
});

function setup(language = 'KO') {
  const auth = { gCookie: 'test-session-cookie', gToken: 'test-csrf' };
  const data = new Map([['url', 'https://example.test'], ['cookie', auth.gCookie], ['token', auth.gToken], ['loginId', 'alice'], ['loginPwd', 'remembered']]);
  const events = [];
  const calls = [];
  const alerts = [];
  let reply = async () => response();
  const storage = {
    async getItem(key) { return data.get(key) ?? null; },
    async multiRemove(keys) { events.push('clear-storage'); keys.forEach(key => data.delete(key)); },
  };
  const cookies = { async clearAll() { events.push('clear-cookies'); } };
  const useSessionStore = create(set => ({ sessionInfo: user, setSessionInfo: sessionInfo => {
    if (!sessionInfo) language = 'KO';
    set({ sessionInfo });
  } }));
  const useEmpStore = create(set => ({ empInfo: { EMP_ID: '1' }, setEmpInfo: empInfo => set({ empInfo }) }));
  const useMenuStore = create(set => ({ menuInfo: [{ CODE: 'HOME' }], setMenuInfo: menuInfo => set({ menuInfo }) }));
  const api = load('src/lib/session.ts', {
    '@react-native-async-storage/async-storage': storage,
    '@react-native-cookies/cookies': cookies,
    'react-native': { Alert: { alert(...args) { alerts.push(args); } } },
    '../i18n': { getLanguage: () => language, trMsg: (_, fallback) => fallback },
    '../stores/sessionStore': { useSessionStore },
    '../stores/empStore': { useEmpStore },
    '../stores/menuStore': { useMenuStore },
  }, {
    globalThis: auth,
    fetch: async (url, options) => { calls.push({ url, options }); return reply(); },
  });
  return { ...api, auth, data, events, calls, alerts, storage, cookies, useSessionStore, useEmpStore, useMenuStore,
    respond: fn => { reply = fn; } };
}

test('세션 확인에 현재 쿠키·CSRF를 보내며 정상 세션은 유지한다', async () => {
  const app = setup();
  assert.equal(await app.checkActiveSession(), 'valid');
  assert.equal(app.calls.length, 1);
  assert.equal(app.calls[0].url, 'https://example.test/api/G1E000000SVC/getInitNewPortal');
  assert.equal(app.calls[0].options.headers.Cookie, 'test-session-cookie');
  assert.equal(app.calls[0].options.headers['X-CSRF-TOKEN'], 'test-csrf');
  assert.deepEqual(JSON.parse(app.calls[0].options.body), { WINS: {} });
  assert.equal(app.useSessionStore.getState().sessionInfo, user);
  assert.equal(app.data.get('cookie'), 'test-session-cookie');
  assert.equal(app.alerts.length, 0);
});

test('401·403·만료 코드·세션 없음은 인증 정보와 화면 데이터를 지운다', async () => {
  for (const [status, body] of [
    [401, new Error('HTML')], [403, new Error('HTML')],
    [200, { TYPE: 200130 }], [200, { STATUS: 403 }],
    [200, { data: { session: null } }], [200, { data: { session: {} } }],
  ]) {
    const app = setup();
    app.respond(async () => response(status, body));
    assert.equal(await app.checkActiveSession(), 'expired');
    assert.equal(app.useSessionStore.getState().sessionInfo, null);
    assert.equal(app.useEmpStore.getState().empInfo, null);
    assert.deepEqual(app.useMenuStore.getState().menuInfo, []);
    assert.equal(app.auth.gCookie, undefined);
    assert.equal(app.auth.gToken, undefined);
    assert.equal(app.data.has('cookie'), false);
    assert.equal(app.data.has('token'), false);
    assert.equal(app.data.get('loginId'), 'alice');
    assert.equal(app.data.get('loginPwd'), 'remembered');
    assert.equal(app.alerts.length, 1);
    assert.equal(app.alerts[0][1], '로그인 유지시간이 만료되어 로그인 화면으로 이동합니다. 다시 로그인해주세요.');
  }
});

test('연결 실패·시간 초과·서버 오류·응답 파싱 오류로는 로그아웃하지 않는다', async () => {
  for (const reply of [
    async () => { throw new Error('offline'); },
    async () => { throw Object.assign(new Error('timeout'), { name: 'AbortError' }); },
    async () => response(500, { TYPE: 200130 }),
    async () => response(200, new Error('invalid JSON')),
    async () => response(200, { TYPE: -1, data: { session: null } }),
    async () => response(200, {}),
  ]) {
    const app = setup();
    app.respond(reply);
    assert.equal(await app.checkActiveSession(), 'unknown');
    assert.equal(app.useSessionStore.getState().sessionInfo, user);
    assert.equal(app.data.has('cookie'), true);
    assert.equal(app.alerts.length, 0);
  }
});

test('로그인 전에는 확인 요청을 보내지 않고 동시에 발생한 확인은 하나로 합친다', async () => {
  const app = setup();
  const first = app.checkActiveSession();
  assert.equal(app.checkActiveSession(), first);
  await first;
  assert.equal(app.calls.length, 1);
  app.useSessionStore.getState().setSessionInfo(null);
  assert.equal(await app.checkActiveSession(), 'unknown');
  assert.equal(app.calls.length, 1);
});

test('이전 계정·서버의 늦은 만료 응답이 새 로그인 세션을 지우지 않는다', async () => {
  for (const change of ['account', 'server']) {
    const app = setup();
    let release;
    app.respond(() => new Promise(resolve => { release = resolve; }));
    const pending = app.checkActiveSession();
    await new Promise(resolve => setImmediate(resolve));
    if (change === 'account') {
      app.useSessionStore.getState().setSessionInfo({ USER_ID: 'bob', COMPANY_CODE: 'TEST' });
      app.auth.gCookie = 'new-cookie';
    } else {
      app.data.set('url', 'https://other.test');
    }
    release(response(401));
    assert.equal(await pending, 'unknown');
    assert.ok(app.useSessionStore.getState().sessionInfo?.USER_ID);
    assert.equal(app.data.has('cookie'), true);
    assert.equal(app.alerts.length, 0);
  }
});

test('업무 API의 403은 재확인하고 단순 권한 부족이면 로그인 상태를 유지한다', async () => {
  const app = setup();
  const context = app.captureSessionContext();
  assert.equal(await app.handleSessionResponse(403, { TYPE: 403 }, context), false);
  assert.equal(app.calls.length, 1);
  assert.equal(app.useSessionStore.getState().sessionInfo, user);
  assert.equal(app.alerts.length, 0);
  app.respond(async () => response(401));
  assert.equal(await app.handleSessionResponse(403, null, context), true);
  assert.equal(app.useSessionStore.getState().sessionInfo, null);
});

test('동시 만료 응답은 안내를 한 번만 표시하며 새 로그인 뒤 만료는 다시 안내한다', async () => {
  const app = setup();
  const context = app.captureSessionContext();
  await Promise.all([
    app.checkActiveSession(),
    app.handleSessionResponse(401, null, context),
    app.handleSessionResponse(200, { TYPE: 200130 }, context),
  ]);
  assert.equal(app.alerts.length, 1);
  assert.equal(app.useSessionStore.getState().sessionInfo, null);
  assert.deepEqual(app.alerts[0][2], [{ text: '확인' }]);
  assert.deepEqual(app.alerts[0][3], { cancelable: false });

  app.useSessionStore.getState().setSessionInfo({ ...user });
  app.auth.gCookie = 'new-cookie';
  app.auth.gToken = 'new-token';
  await app.handleSessionResponse(401, null, app.captureSessionContext());
  assert.equal(app.alerts.length, 2);
});

test('세션 정리로 언어가 초기화되어도 기존 사용 언어로 만료를 안내한다', async () => {
  const app = setup('EN');
  await app.handleSessionResponse(401, null, app.captureSessionContext());
  assert.equal(app.alerts[0][0], 'Notice');
  assert.equal(app.alerts[0][1], 'Your session has expired. You will be taken to the login screen. Please sign in again.');
  assert.deepEqual(app.alerts[0][2], [{ text: 'OK' }]);
});

test('업무 API의 명시적 만료는 즉시 정리하고 오래된 응답·서버 오류는 무시한다', async () => {
  const app = setup();
  const context = app.captureSessionContext();
  assert.equal(await app.handleSessionResponse(500, { TYPE: 200130 }, context), false);
  app.useSessionStore.getState().setSessionInfo({ ...user });
  assert.equal(await app.handleSessionResponse(401, null, context), false);
  assert.equal(await app.handleSessionResponse(200, { TYPE: 200130 }, app.captureSessionContext()), true);
  assert.equal(app.calls.length, 0);
  assert.equal(app.useSessionStore.getState().sessionInfo, null);
});

test('공통 API는 JSON이 아닌 만료 응답도 세션 처리기로 전달한다', async () => {
  for (const body of [{ TYPE: 200130 }, new Error('HTML')]) {
    const app = setup();
    const handled = [];
    const api = load('src/lib/fetch.js', {
      '@/src/i18n': { trMsg: (_, fallback) => fallback },
      '@/src/lib/env': () => ({ fetchURL: 'https://example.test' }),
      '@/src/lib/util': { isEmpty: () => true },
      './session': { captureSessionContext: app.captureSessionContext, async handleSessionResponse(...args) { handled.push(args); return true; } },
      '@react-native-async-storage/async-storage': app.storage,
      '@react-native-cookies/cookies': app.cookies,
      lodash: require('lodash'),
      'react-native': { Alert: {}, Image: {} },
    }, { global: app.auth, fetch: async () => response(401, body), console: { log() {}, error() {} } }).default;
    await api.request('TEST', 'read', { body: '{}' });
    assert.equal(handled.length, 1);
    assert.equal(handled[0][0], 401);
    assert.equal(handled[0][1], body instanceof Error ? null : body);
    assert.equal(handled[0][2].session, user);
  }
});

test('인증 정보가 없거나 저장소 정리에 실패해도 만료된 화면은 로그인 상태에서 벗어난다', async () => {
  const app = setup();
  app.auth.gToken = undefined;
  app.storage.multiRemove = async () => { throw new Error('storage unavailable'); };
  assert.equal(await app.checkActiveSession(), 'expired');
  assert.equal(app.useSessionStore.getState().sessionInfo, null);
  assert.equal(app.calls.length, 0);
});

test('인증된 화면의 포커스 이벤트가 세션 확인을 실행한다', () => {
  let checks = 0;
  const imports = new Proxy({
    react: require('react'),
    '@/src/i18n': { useLanguageVersion() {}, trMsg: (_, fallback) => fallback },
    '@react-navigation/stack': { createStackNavigator: () => ({ Navigator: 'Navigator', Screen: 'Screen' }) },
    '../lib/session': { async checkActiveSession() { checks++; } },
  }, { has: () => true, get: (target, key) => target[key] ?? 'ScreenComponent' });
  const { HomeNavigator } = load('src/navigation/HomeNavigator.tsx', imports);
  const navigator = HomeNavigator({});
  assert.equal(checks, 0);
  navigator.props.screenListeners.focus();
  navigator.props.screenListeners.focus();
  assert.equal(checks, 2);
});

test('앱 복귀 시만 확인하고 로그아웃 뒤 로그인 화면을 표시하며 구독을 정리한다', () => {
  const app = setup();
  let effect;
  let onChange;
  let removed = false;
  let checks = 0;
  const useStore = store => selector => selector(store.getState());
  const { default: RootNavigator } = load('src/navigation/RootNavigator.tsx', {
    react: {
      ...require('react'),
      useEffect(fn) { effect = fn; },
      useLayoutEffect() {},
      useState: () => [false, () => {}],
    },
    'react-native': { AppState: { currentState: 'active', addEventListener(name, listener) {
      assert.equal(name, 'change');
      onChange = listener;
      return { remove() { removed = true; } };
    } } },
    '../lib/session': { async checkActiveSession() { checks++; } },
    '@/src/i18n/portalSession': {},
    '@/src/i18n/signInLanguage': {},
    '@/src/stores/empStore': { useEmpStore: useStore(app.useEmpStore) },
    '@/src/stores/menuStore': { useMenuStore: useStore(app.useMenuStore) },
    '@/src/stores/sessionStore': { useSessionStore: useStore(app.useSessionStore) },
    '@/src/stores/loginStore': { useLoginStore: selector => selector({ loginInfo: {}, setLoginInfo() {} }) },
    '@react-native-async-storage/async-storage': app.storage,
    '@react-navigation/native': { NavigationContainer: 'NavigationContainer' },
    '../components': { LVLoadingIndicator: 'Loading' },
    '../lib': { Fetch: {}, Util: { isEmpty: value => !value?.USER_ID } },
    './HomeNavigator': { HomeNavigator: 'HomeNavigator' },
    './SignInNavigator': 'SignInNavigator',
  });
  assert.equal(RootNavigator().props.children.type, 'HomeNavigator');
  const cleanup = effect();
  onChange('active');
  onChange('background');
  assert.equal(checks, 0);
  onChange('active');
  onChange('active');
  assert.equal(checks, 1);
  cleanup();
  assert.equal(removed, true);
  app.useSessionStore.getState().setSessionInfo(null);
  assert.equal(RootNavigator().props.children.type, 'SignInNavigator');
  assert.equal(effect(), undefined);
});
