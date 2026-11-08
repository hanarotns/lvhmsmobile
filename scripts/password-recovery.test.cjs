/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');

// 실제 화면의 이벤트와 상태를 실행하고 네이티브 UI 및 API만 대체합니다.
function setup() {
  const state = [];
  const calls = [];
  let cursor = 0;
  let mounted = false;
  let backCount = 0;
  let sendResult;
  let authResult = { AUTH_YN: 'Y' };
  const react = {
    ...React,
    useState(initial) {
      const slot = cursor++;
      if (!(slot in state)) state[slot] = initial;
      return [state[slot], value => {
        state[slot] = typeof value === 'function' ? value(state[slot]) : value;
      }];
    },
    useEffect(effect) {
      if (!mounted) { mounted = true; effect(); }
    },
  };
  const actions = {
    async sendSMSForCP(payload) { calls.push({ name: 'sendSMSForCP', payload }); return sendResult ?? { TYPE: 1 }; },
    async checkAuthNumber(payload) { calls.push({ name: 'checkAuthNumber', payload }); return authResult; },
    async resetPassword(payload) { calls.push({ name: 'resetPassword', payload }); return { TYPE: 1 }; },
  };
  const source = fs.readFileSync(path.join(__dirname, '../src/screens/SignIn/SGN030101.tsx'), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
  }).outputText;
  const module = { exports: {} };
  const mocks = {
    react,
    'react-native': { Alert: { alert() {} }, StyleSheet: { create: x => x }, View: 'View' },
    '@/src/components': { KeyboardAwareScrollView: 'Scroll', LVButton: 'Button', LVRadioButton: 'Radio', LVLoadingIndicator: 'Loading', LVStyles: {}, SafeAreaView: 'SafeArea', Text: 'Text', TextField: 'TextField' },
    '@/src/lib': { Util: { toastMsg() {} } },
    '@/src/i18n/signInLanguage': { useSignInLanguage: () => ({ trMsg: (_, fallback) => fallback }) },
    '@react-navigation/native': { useIsFocused: () => true },
    './Action': actions,
  };
  new Function('require', 'module', 'exports', compiled)(id => {
    assert.ok(id in mocks, `Unexpected import: ${id}`);
    return mocks[id];
  }, module, module.exports);

  function render() {
    cursor = 0;
    const tree = module.exports.default({ navigation: { goBack: () => backCount++ } });
    const nodes = [];
    function visit(node) {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!node || typeof node !== 'object') return;
      nodes.push(node);
      visit(node.props?.children);
    }
    visit(tree);
    return nodes;
  }
  render();
  const fields = () => render().filter(node => node.type === 'TextField').map(node => node.props);
  const button = title => render().find(node => node.type === 'Button' && node.props.title === title)?.props;
  const radio = title => render().find(node => node.type === 'Radio' && node.props.title === title).props;
  function fill(contact) {
    fields()[0].onChangeValue('01012345678');
    fields()[1].onChangeValue('테스트');
    fields()[2].onChangeValue(contact);
  }
  async function verify() {
    await button('인증요청').onPress();
    fields()[3].onChangeValue('123456');
    await button('확인').onPress();
  }
  function fillPasswords() {
    fields()[3].onChangeValue('Newpass1!');
    fields()[4].onChangeValue('Newpass1!');
  }
  return { calls, fields, button, radio, fill, verify, fillPasswords, backCount: () => backCount,
    setSendResult: result => { sendResult = result; }, setAuthResult: result => { authResult = result; } };
}

for (const [method, input, expected, keyboard] of [
  ['휴대폰 번호', '01012345678', { USER_CP: '01012345678' }, 'numeric'],
  ['이메일', ' user.name+test@example.com ', { EMAIL: 'user.name+test@example.com' }, 'email-address'],
]) {
  test(`${method} 선택 시 기존 API의 발송·확인·재설정 payload를 구분한다`, async () => {
    const app = setup();
    app.radio(method).onPress();
    assert.equal(app.radio(method).gubun, true);
    assert.equal(app.fields()[2].keyboardType, keyboard);
    assert.equal(app.button('인증요청').disabled, true);
    app.fill(input);
    assert.equal(app.button('인증요청').disabled, false);
    await app.verify();
    assert.equal(app.button('비밀번호 재설정').disabled, true);
    app.fillPasswords();
    assert.equal(app.button('비밀번호 재설정').disabled, false);
    await app.button('비밀번호 재설정').onPress();
    assert.deepEqual(app.calls.map(call => call.name), ['sendSMSForCP', 'checkAuthNumber', 'resetPassword']);
    for (const { payload } of app.calls) {
      assert.deepEqual(Object.fromEntries(Object.entries(payload).filter(([key]) => ['USER_CP', 'EMAIL'].includes(key))), expected);
    }
    assert.equal(app.calls[0].payload.REQ_SCREEN, 'FINDPW');
    assert.equal(app.calls[1].payload.AUTH_CODE, '123456');
    assert.equal(app.calls[2].payload.PW, 'Newpass1!');
    assert.equal(app.backCount(), 1);
  });
}

test('인증 방식을 바꾸면 연락처·인증번호·비밀번호·인증 상태를 초기화한다', async () => {
  const app = setup();
  app.fill('01012345678');
  await app.verify();
  app.fillPasswords();
  assert.equal(app.button('비밀번호 재설정').disabled, false);
  app.radio('이메일').onPress();
  assert.equal(app.fields().length, 3);
  assert.equal(app.fields()[2].value, '');
  assert.equal(app.fields()[0].disabled, false);
  assert.equal(app.button('비밀번호 재설정').disabled, true);
  app.fill('new@example.com');
  await app.verify();
  assert.equal(app.fields()[3].value, '');
  assert.equal(app.fields()[4].value, '');
  assert.equal(app.button('비밀번호 재설정').disabled, true);
  assert.equal(app.calls.at(-1).payload.EMAIL, 'new@example.com');
  assert.equal('USER_CP' in app.calls.at(-1).payload, false);
});

test('형식 오류와 틀린 인증번호를 차단하고 요청 중 인증 방식 전환을 막는다', async () => {
  const app = setup();
  app.radio('이메일').onPress();
  app.fill('invalid-email');
  assert.equal(app.button('인증요청').disabled, true);
  app.fields()[2].onChangeValue('user@example.com');
  let resolve;
  app.setSendResult(new Promise(done => { resolve = done; }));
  const pending = app.button('인증요청').onPress();
  app.radio('휴대폰 번호').onPress();
  assert.equal(app.radio('이메일').gubun, true);
  resolve({ TYPE: 1 });
  await pending;
  assert.equal(app.button('확인').disabled, true);
  app.fields()[3].onChangeValue('123456');
  app.setAuthResult({ AUTH_YN: 'N' });
  await app.button('확인').onPress();
  assert.equal(app.button('비밀번호 재설정').disabled, true);
  app.radio('휴대폰 번호').onPress();
  assert.equal(app.fields()[2].value, '');
  app.fill('01012345678');
  await app.button('인증요청').onPress();
  assert.equal(app.fields()[3].value, '');
});
