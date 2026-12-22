/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const jsxReact = {
  Fragment: 'Fragment',
  createElement: (type, props, ...children) => ({ type, props: props ?? {}, children: children.flat(Infinity) }),
};
const buttonStyles = {
  defaultButton: 'defaultButton', whiteBgButton: 'whiteBgButton',
  grayBgButton: 'grayBgButton', whiteBgButtonText: 'whiteBgButtonText',
};
const elements = (node, type) => {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(child => elements(child, type));
  if (typeof node.type === 'function') return elements(node.type({ ...node.props, children: node.children }), type);
  return [...(node.type === type ? [node] : []), ...elements(node.children, type), ...elements(node.props?.contents, type), ...elements(node.props?.children, type)];
};

const utilSource = ts.createSourceFile('util.js', fs.readFileSync(path.resolve(__dirname, '../src/lib/util.js'), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const utilFunctions = utilSource.statements.filter(node => ts.isVariableStatement(node)
  && ['isEmpty', 'convertDateTime'].includes(node.declarationList.declarations[0].name.getText(utilSource)));
const displayUtil = new Function(utilFunctions.map(node => node.getText(utilSource)).join('\n') + '\nreturn { isEmpty, convertDateTime };')();

function setup(handler = () => ({ TYPE: 1 }), language = 'KO', empOverrides = {}) {
  const calls = [];
  const actionMessages = [];
  const actionAlerts = [];
  const cache = new Map();
  const translate = (id, fallback, params) => {
    const messages = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../i18n/new-messages.json'))).messages;
    const message = messages.find(row => row.MSG_ID === id)?.[language] ?? fallback;
    return message.replace(/\{(\w+)\}/g, (match, key) => params && Object.hasOwn(params, key) ? String(params[key]) : match);
  };
  const request = async (service, method, options) => {
    const body = JSON.parse(options.body);
    calls.push({ service, method, body });
    return handler(service, method, body);
  };
  function load(relative) {
    const file = path.resolve(__dirname, '..', relative);
    if (cache.has(file)) return cache.get(file).exports;
    const module = { exports: {} };
    cache.set(file, module);
    let source = fs.readFileSync(file, 'utf8');
    // Native-free tests use the actual screen-local workflows, without rendering React.
    if (/ROV010\d+\.tsx$/.test(file)) {
      const marker = source.indexOf('// 화면 표시');
      const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const declarations = parsed.statements.filter(node => ts.isVariableStatement(node)
        && (node.getStart(parsed) > marker || ['allFilter', 'restFilter'].includes(node.declarationList.declarations[0].name.getText(parsed))));
      const names = declarations.map(node => node.declarationList.declarations[0].name.getText(parsed));
      source = "import dayjs from 'dayjs';\nimport { trMsg } from '@/src/i18n';\n" + declarations.map(node => node.getText(parsed)).join('\n')
        + '\nexport { ' + names.join(', ') + ' };';
    }
    const compiled = ts.transpileModule(source, {
      fileName: file, reportDiagnostics: true,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    });
    assert.equal(compiled.diagnostics.length, 0);
    new Function('require', 'module', 'exports', compiled.outputText)(name => {
      if (name === '@/src/i18n') return { trMsg: translate };
      if (name === '@/src/lib') return { Fetch: { request }, Util: { toastMsg: (message, type) => actionMessages.push({ message, type }) } };
      if (name === 'react-native') return { Alert: { alert: (title, message, buttons) => actionAlerts.push({ title, message, buttons }) } };
      if (name === 'dayjs') return require('dayjs');
      if (name.startsWith('.')) {
        const base = path.resolve(path.dirname(file), name);
        return load(fs.existsSync(base + '.ts') ? base + '.ts' : base + '.tsx');
      }
      throw new Error('Unexpected import: ' + name);
    }, module, module.exports);
    return module.exports;
  }
  const action = load('src/screens/RewardOvertime/Action.tsx');
  const list = load('src/screens/RewardOvertime/ROV010101.tsx');
  const planned = load('src/screens/RewardOvertime/ROV010201.tsx');
  const confirmed = load('src/screens/RewardOvertime/ROV010202.tsx');
  const detail = load('src/screens/RewardOvertime/ROV010301.tsx');
  // Execute the real handlers with stored hook state, without native rendering.
  const screen = (name, params = {}, autoConfirm = true, autoComplete = true) => {
    const isDashboard = name === 'APR010101';
    const helpers = name === 'ROV010101' ? list : name === 'ROV010201' ? planned : name === 'ROV010202' ? confirmed : detail;
    const file = path.resolve(__dirname, '../src/screens', isDashboard ? 'Approval' : 'RewardOvertime', name + '.tsx');
    const source = fs.readFileSync(file, 'utf8');
    const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const declaration = parsed.statements.filter(ts.isVariableStatement)
      .flatMap(statement => [...statement.declarationList.declarations])
      .find(node => node.name.getText(parsed) === name);
    const statements = declaration.initializer.body.statements;
    const names = [];
    const bindingNames = node => {
      if (ts.isIdentifier(node)) names.push(node.text);
      else if (ts.isArrayBindingPattern(node) || ts.isObjectBindingPattern(node)) {
        node.elements.forEach(element => { if (ts.isBindingElement(element)) bindingNames(element.name); });
      }
    };
    const body = [];
    for (const statement of statements) {
      if (ts.isReturnStatement(statement)) break;
      if (ts.isVariableStatement(statement)) statement.declarationList.declarations.forEach(node => bindingNames(node.name));
      body.push(statement.getText(parsed));
    }
    const ui = statements.find(ts.isReturnStatement).expression.getText(parsed);
    const code = ts.transpileModule('return () => {' + body.join('\n') + '\nreturn {' + names.join(',') + ', view: () => (' + ui + ')};};', {
      compilerOptions: { target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React },
    }).outputText;
    const slots = [], messages = [], refreshes = [], navigation = [], alerts = [], timers = [];
    let cursor = 0;
    const env = {
      React: { ...jsxReact, useCallback: fn => fn }, LVStyles: buttonStyles, styles: {}, icon: {},
      setTimeout: (callback, delay) => { timers.push({ callback, delay }); if (autoComplete) callback(); return timers.length; },
      ...helpers, Action: isDashboard ? load('src/screens/Approval/Action.tsx') : action,
      COMAction: load('src/screens/Common/Action.tsx'), dayjs: require('dayjs'), trMsg: translate,
      getLanguage: () => language, useIsFocused: () => true,
      useLoginStore: selector => selector({}), useSessionStore: selector => selector({}),
      useLanguageVersion() {}, useEffect() {}, useFocusEffect() {}, useCallback: fn => fn, useMemo: fn => fn(),
      getApproverActions: load('src/screens/Common/approval.ts').getApproverActions,
      useRef(value) { const index = cursor++; slots[index] ??= { current: value }; return slots[index]; },
      useState(value) {
        const index = cursor++;
        if (!(index in slots)) slots[index] = typeof value === 'function' ? value() : value;
        return [slots[index], next => { slots[index] = typeof next === 'function' ? next(slots[index]) : next; }];
      },
      useRoute: () => ({ params }),
      useNavigation: () => ({ goBack: () => navigation.push('back'), navigate: (screen, params) => navigation.push({ screen, params }) }),
      useEmpStore: selector => selector({ empInfo: { COMPANY_CODE: 'TEST', EMP_ID: 'EMP1', OT_TOT_TIME_DISP_YN: 'Y', ...empOverrides } }),
      useRefreshStore: selector => {
        const state = { leaveRefresh: false, setLeaveRefresh: value => refreshes.push(value) };
        return selector ? selector(state) : state;
      },
      Util: { ...displayUtil, toastMsg: (message, type) => messages.push({ message, type }) },
      Alert: { alert: (title, message, buttons) => {
        alerts.push({ title, message, buttons });
        if (autoConfirm) buttons.find(button => button.onPress)?.onPress();
      } },
    };
    if (isDashboard) {
      const constants = parsed.statements.filter(ts.isVariableStatement).filter(statement =>
        ['PAGE_SIZE', 'sortedArr', 'allFilter'].includes(statement.declarationList.declarations[0].name.getText(parsed)));
      const constantCode = ts.transpileModule(constants.map(node => node.getText(parsed)).join('\n')
        + '\nreturn { PAGE_SIZE, sortedArr, allFilter };', { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
      Object.assign(env, new Function('trMsg', constantCode)(translate));
    }
    const visitTags = node => {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const tag = node.tagName.getText(parsed);
        if (/^[A-Za-z]+$/.test(tag) && !(tag in env)) env[tag] = tag;
      }
      ts.forEachChild(node, visitTags);
    };
    visitTags(parsed);
    for (const statement of parsed.statements.filter(ts.isVariableStatement)) {
      const node = statement.declarationList.declarations[0];
      if (!ts.isArrowFunction(node.initializer) || node.name.getText(parsed) === name) continue;
      const hasJsxReturn = node.initializer.body.statements?.some(child => {
        if (!ts.isReturnStatement(child)) return false;
        let expression = child.expression;
        while (expression && ts.isParenthesizedExpression(expression)) expression = expression.expression;
        return expression && (ts.isJsxElement(expression) || ts.isJsxFragment(expression) || ts.isJsxSelfClosingElement(expression));
      });
      if (!hasJsxReturn) continue;
      const componentName = node.name.getText(parsed);
      const componentCode = ts.transpileModule(statement.getText(parsed) + '\nreturn ' + componentName + ';', {
        compilerOptions: { target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React },
      }).outputText;
      const bindings = Object.entries(env).filter(([key]) => key !== componentName);
      env[componentName] = new Function(...bindings.map(([key]) => key), componentCode)(...bindings.map(([, value]) => value));
    }
    const component = new Function(...Object.keys(env), code)(...Object.values(env));
    const render = () => { cursor = 0; return component(); };
    return {
      render, messages, refreshes, navigation, alerts, timers,
      view: () => render().view(),
      async act(handler, ...args) {
        await render()[handler](...args);
        await new Promise(resolve => setImmediate(resolve));
        return render();
      },
    };
  };
  return {
    ...action, ...list, ...planned, ...confirmed, ...detail, calls, actionMessages, actionAlerts, http: action, screen,

  };
}
const applicant = { companyCode: 'TEST', employeeId: 'EMP1', name: 'Tester', department: 'Development', position: 'Staff' };
const from = new Date(2026, 11, 1), to = new Date(2026, 11, 31);
const planRow = {
  COMPANY_CODE: 'TEST', EMP_ID: 'EMP1', EMP_NAME: 'Tester', JOB_NO: 'RW-1',
  ND_DATE: '20261205', START_TIME: '0830', CLOSING_DATE: '20261205', CLOSING_TIME: '1700',
  AP_STATUS: 'A', AP_STATUS_NAME: 'Approved', ND_TYPE: 'T', REASON: 'Support', HOLI_GUBUN: 'Y',
};
const confirmationRow = {
  ...planRow, AP_STATUS: '', AP_STATUS_NAME: '',
  WA_START_DATE: '20261205', WA_START_TIME: '0844', WA_END_DATE: '20261205', WA_END_TIME: '1707',
  APPLY_START_DATE: '20261205', APPLY_START_TIME: '0844', APPLY_END_DATE: '20261205', APPLY_END_TIME: '1707',
};
function detailResponses(service, method) {
  const key = service.replace(/SVC$/, '');
  if (method === 'get') {
    if (service === 'PORU010399SVC') return { TYPE: 1, PORU010399G1: [] };
    return { TYPE: 1, [key + 'G1']: service === 'PORU010336SVC' ? [planRow] : [confirmationRow] };
  }
  if (method === 'getApproval33') return { TYPE: 1, [key + 'G33']: [{ AP_TYPE: 'AP', AP_EMP_ID: 'EMP2' }] };
  if (method === 'getOnTime') return { TYPE: 1, [key + 'F1']: [{ WORK_CODE: 'DAY', ON_TIME: '0800' }] };
  if (method === 'weekTime') return { TYPE: 1, [key + 'F1']: [{ RC_WEEK_HOUR: '12.5', RC_MONTH_HOUR: '30' }] };
  if (method === 'calTime') return { TYPE: 1, [key + 'F1']: [{ OVER_TIME: '8', RC_WEEK: '49', RC_MONTH: '12' }] };
  if (method === 'accrueTime') return { TYPE: 1, [key + 'F1']: [{ RC_WEEK_HOUR: '12.5', RC_MONTH_HOUR: '30' }] };
  return { TYPE: 1 };
}

test('성공한 빈 목록은 빈 현황과 합계 0으로 표시한다', async () => {
  for (const value of [[], null, undefined]) {
    const api = setup(service => ({ TYPE: 1, [service.replace(/SVC$/, '') + 'G1']: value }));
    const screen = api.screen('ROV010101');
    const state = await screen.act('getList', from, to);
    assert.deepEqual(state.list, []);
    assert.equal(state.stats.TOTAL_HOURS, 0);
    assert.deepEqual(api.calls.map(call => call.method), ['get', 'get']);
  }
});

test('조회 결과 없음(TYPE: 0)은 토스트 없이 빈 현황으로 표시한다', async () => {
  for (const type of [0, '0']) {
    const api = setup(service => ({
      TYPE: type, MSG: '조회된 데이터가 없습니다.',
      [service.replace(/SVC$/, '') + 'G1']: [],
    }));
    const screen = api.screen('ROV010101');
    const state = await screen.act('getList', from, to);
    assert.deepEqual(state.list, []);
    assert.equal(state.stats.TOTAL_HOURS, 0);
    assert.deepEqual(screen.messages, []);
    assert.deepEqual(api.actionMessages, []);
    assert.equal(state.loading, false);
    assert.deepEqual(api.calls.map(call => call.method), ['get', 'get']);
  }
});

test('예정 또는 확정만 조회 결과가 없어도 다른 목록을 표시하고 토스트를 띄우지 않는다', async () => {
  for (const emptyService of ['PORU010336SVC', 'PORU010337SVC']) {
    const api = setup(service => service === emptyService
      ? { TYPE: 0, MSG: '조회된 데이터가 없습니다.' }
      : { TYPE: 1, [service.replace(/SVC$/, '') + 'G1']: [service === 'PORU010336SVC' ? planRow : { ...confirmationRow, CONFIRM_JOB_NO: 'RC-1' }] });
    const screen = api.screen('ROV010101');
    const state = await screen.act('getList', from, to);
    assert.equal(state.list.length, 1);
    assert.deepEqual(screen.messages, []);
    assert.deepEqual(api.actionMessages, []);
    assert.equal(state.loading, false);
  }
});

test('목록은 예정번호로 결합하고 합계는 결재 완료한 확정시간만 사용한다', async () => {
  const plans = ['A', 'A', 'S', 'W', 'R'].map((status, index) => ({ ...planRow, JOB_NO: 'RW-' + index }));
  const confirmations = ['A', 'A', 'S', 'W', 'R'].map((status, index) => ({ ...confirmationRow, JOB_NO: 'RW-' + index, CONFIRM_JOB_NO: 'RC-' + index, AP_STATUS: status, RC_HOUR: index === 1 ? '2.5' : '8' }));
  const api = setup(service => ({ TYPE: 1, [service.replace(/SVC$/, '') + 'G1']: service === 'PORU010336SVC' ? plans : confirmations }));
  const state = await api.screen('ROV010101').act('getList', from, to);
  assert.equal(state.list.length, 5);
  assert.equal(state.stats.TOTAL_HOURS, 10.5);
  assert.equal(state.list[0].planStatus, 'A');
  assert.equal(state.list[0].confirmationStatus, 'A');
  assert.equal(state.list[0].canConfirm, false);
  const payload = api.calls[0].body.PORU010336F1;
  assert.equal(payload.SS_EMP_ID, 'EMP1');
  assert.equal(payload.DATE_GUBUN, 'OT_DATE');
  assert.equal(payload.S_ADD_DATE_FROM, '20261201');
});

test('예정이 검색기간에 없는 확정도 표시하고 예정 상태를 임의로 확정하지 않는다', async () => {
  const row = { ...confirmationRow, CONFIRM_JOB_NO: 'RC-1', AP_STATUS: 'A', RC_HOUR: '8' };
  const api = setup(service => ({ TYPE: 1, [service.replace(/SVC$/, '') + 'G1']: service === 'PORU010336SVC' ? [] : [row] }));
  const state = await api.screen('ROV010101').act('getList', from, to);
  assert.equal(state.list.length, 1);
  assert.equal(state.list[0].planStatus, '');
  assert.equal(state.stats.TOTAL_HOURS, 8);
});

test('목록 API 오류는 OVT Action처럼 서버 메시지를 토스트로 표시하고 반환한다', async () => {
  const api = setup(() => ({ TYPE: -1, MSG: 'Failed' }));
  for (const kind of ['planned', 'confirmed']) {
    assert.deepEqual(await api.http.getList(kind, {}), []);
  }
  assert.deepEqual(api.actionMessages, [
    { message: 'Failed', type: 'error' },
    { message: 'Failed', type: 'error' },
  ]);
});

test('모든 ROV 조회 API는 결과 없음은 조용히 반환하고 TYPE -1만 서버 메시지로 알린다', async () => {
  const queries = [
    ['getList', ['planned', {}], []],
    ['getList', ['confirmed', {}], []],
    ['getUserWSEInfo', [{}], {}],
    ['calTime', ['planned', {}], {}],
    ['calTime', ['confirmed', {}], {}],
    ['accrueTime', [{}], {}],
    ['weekTime', [{}], {}],
    ['getOnTime', [{}], {}],
    ['getApproval33', ['planned', {}], []],
    ['getApproval33', ['confirmed', {}], []],
    ['getClearInfo', [{}], {}],
  ];
  for (const type of [0, 1, -1]) {
    const api = setup(() => ({ TYPE: type, MSG: 'Server message' }));
    for (const [name, args, empty] of queries) {
      assert.deepEqual(await api.http[name](...args), empty, `${name}: TYPE ${type}`);
    }
    assert.deepEqual(api.actionMessages, type === -1
      ? queries.map(() => ({ message: 'Server message', type: 'error' })) : []);
    assert.equal(api.calls.length, queries.length);
  }
});

test('잘못된 조회 응답과 누락된 시간은 합계를 0으로 표시하지 않는다', async () => {
  for (const response of [undefined, { TYPE: 1, PORU010336G1: {} }]) {
    const api = setup(() => response);
    const screen = api.screen('ROV010101');
    const state = await screen.act('getList', from, to);
    assert.deepEqual(state.list, []);
    assert.equal(state.stats.TOTAL_HOURS, undefined);
    assert.equal(screen.messages.at(-1).type, 'error');
  }
  const api = setup(service => ({ TYPE: 1, [service.replace(/SVC$/, '') + 'G1']: service === 'PORU010336SVC' ? [planRow] : [{ ...confirmationRow, CONFIRM_JOB_NO: 'RC-1', AP_STATUS: 'A' }] }));
  const state = await api.screen('ROV010101').act('getList', from, to);
  assert.equal(state.stats.TOTAL_HOURS, undefined);
});

test('예정 신규·수정은 준비된 화면 값으로 보상 저장 API만 호출한다', async () => {
  for (const edit of [false, true]) {
    const api = setup(detailResponses);
    const screen = api.screen('ROV010201');
    const plan = { ...screen.render().overtimeInfo, source: edit ? { ...planRow, AP_STATUS: 'W' } : {}, reason: ' Support ', remarks: ' Note ', includeEarly: true, holiday: true };
    await screen.act('setOvertimeInfo', plan);
    await screen.act('setApprovalLine', [{ AP_TYPE: 'AP', AP_EMP_ID: 'EMP2' }]);
    await screen.act('handleSubmit');
    assert.deepEqual(api.calls.map(call => call.method), ['saveApproval']);
    const save = api.calls[0];
    assert.equal(save.service, 'PORU010336SVC');
    assert.equal(save.body.PORU010336F23.ND_TYPE, 'T');
    assert.equal(save.body.PORU010336F23.XX_CHECK, 'Y');
    assert.equal(save.body.PORU010336F23.HOLI_GUBUN, 'Y');
    assert.equal(save.body.PORU010336F23.HOME_GUBUN, 'N');
    assert.equal(save.body.PORU010336F23.REASON, ' Support ');
    assert.equal(save.body.PORU010336F23.REMARKS, ' Note ');
    assert.equal(save.body.PORU010336F23.JOB_NO, edit ? 'RW-1' : undefined);
    assert.deepEqual(screen.refreshes, [true]);
  }
});

test('예정 편집은 예정 조회·결재선·누적시간만 조회하고 확정 API는 사용하지 않는다', async () => {
  const api = setup((service, method) => method === 'get' && service === 'PORU010336SVC'
    ? { TYPE: 1, PORU010336G1: [{ ...planRow, AP_STATUS: 'W' }] } : detailResponses(service, method));
  const screen = api.screen('ROV010201', { source: { plan: planRow, viewer: applicant } });
  const state = await screen.act('mount');
  assert.equal(state.overtimeInfo.reason, 'Support');
  assert.equal(state.approvalLine.length, 1);
  assert.deepEqual(api.calls.map(call => call.method), ['get', 'getApproval33', 'calTime', 'accrueTime']);
  assert.ok(api.calls.every(call => call.service === 'PORU010336SVC'));
});

test('예정 초기 근태·누적시간은 웹 응답을 쓰고 날짜 변경에 재조회하지 않는다', async () => {
  const api = setup((service, method) => method === 'getUserWSEInfo'
    ? { TYPE: 1, PORU010336F1: { WA_END_DATE: '20261206', WA_END_TIME: '0130', HOLI_GUBUN: 'Y' } } : detailResponses(service, method));
  const screen = api.screen('ROV010201');
  let state = await screen.act('mount');
  assert.deepEqual(state.accumulatedHours, { week: 12.5, month: 30 });
  assert.equal(state.overtimeInfo.end.getDate(), 6);
  assert.equal(state.overtimeInfo.end.getHours(), 1);
  assert.equal(state.overtimeInfo.end.getMinutes(), 30);
  assert.equal(state.overtimeInfo.holiday, true);
  api.calls.length = 0;
  state = await screen.act('handleBothDate', new Date(2026, 11, 7, 9));
  assert.equal(api.calls.length, 0);
  assert.equal(state.overtimeInfo.start.getTime(), state.overtimeInfo.end.getTime());
});

test('확정 편집의 최초 조회는 표시용 결재선을 중복 조회하지 않는다', async () => {
  const api = setup(detailResponses);
  const state = await api.screen('ROV010202', { source: { plan: planRow, confirmation: confirmationRow, viewer: applicant } }).act('mount');
  assert.deepEqual(state.accumulatedHours, { week: 12.5, month: 30, requested: 8, weekTotal: 20.5, monthTotal: 38 });
  assert.equal(state.approvalLine.length, 1);
  assert.equal(api.calls.filter(call => call.method === 'getApproval33').length, 1);
  assert.equal(api.calls.filter(call => call.method === 'getOnTime').length, 1);
  assert.equal(api.calls.filter(call => call.method === 'weekTime').length, 1);
  assert.equal(api.calls.filter(call => call.method === 'calTime').length, 1);
  assert.ok(!api.calls.some(call => call.service === 'PORU010399SVC'));
});

test('확정 입력 변경은 시간을 바꿀 때만 calTime을 호출하고 누적시간을 재사용한다', async () => {
  const api = setup(detailResponses);
  const screen = api.screen('ROV010202', { source: { plan: planRow, confirmation: confirmationRow, viewer: applicant } });
  await screen.act('mount');
  api.calls.length = 0;
  await screen.act('setIsChange', true);
  await screen.act('setChangeReason', 'Correction');
  await screen.act('setApprovalLine', [{ AP_EMP_ID: 'EMP3' }]);
  assert.equal(api.calls.length, 0);
  await screen.act('changeTo', new Date(2026, 11, 5, 18));
  assert.deepEqual(api.calls.map(call => call.method), ['calTime']);
  const state = screen.render();
  assert.equal(state.accumulatedHours.week, 12.5);
  assert.equal(state.accumulatedHours.month, 30);
  assert.equal(state.accumulatedHours.monthTotal, 38);
});

test('저장된 확정의 누적시간에서 자기 신청시간을 중복 가산하지 않는다', async () => {
  const saved = { ...confirmationRow, CONFIRM_JOB_NO: 'RC-1', AP_STATUS: 'W', RC_HOUR: '8', RC_WEEK_HOUR: '20.5', RC_MONTH_HOUR: '38' };
  const api = setup((service, method) => service === 'PORU010337SVC' && method === 'get'
    ? { TYPE: 1, PORU010337G1: [saved] } : detailResponses(service, method));
  const state = await api.screen('ROV010202', { source: { plan: planRow, confirmation: saved, viewer: applicant } }).act('mount');
  assert.equal(state.accumulatedHours.weekTotal, 20.5);
  assert.equal(state.accumulatedHours.monthTotal, 38);
  assert.ok(!api.calls.some(call => call.method === 'weekTime'));
});

test('확정 상신은 화면에 계산된 값으로 저장 API만 호출한다', async () => {
  const api = setup(detailResponses);
  const screen = api.screen('ROV010202', { source: { plan: planRow, confirmation: confirmationRow, viewer: applicant } });
  await screen.act('mount');
  await screen.act('setIsChange', true);
  await screen.act('setChangeReason', ' Correction ');
  await screen.act('changeFrom', new Date(2026, 11, 5, 9));
  await screen.act('changeTo', new Date(2026, 11, 5, 18));
  api.calls.length = 0;
  await screen.act('handleSubmit');
  assert.deepEqual(api.calls.map(call => call.method), ['saveApproval']);
  const save = api.calls[0];
  assert.equal(save.service, 'PORU010337SVC');
  assert.equal(save.body.PORU010337F23.RC_CHANGE_REASON, ' Correction ');
  assert.equal(save.body.PORU010337F23.CHANGE_CHECK, 'Y');
  assert.equal(save.body.PORU010337F23.START_TIME, '0900');
  assert.equal(save.body.PORU010337F23.APPLY_MONTH_HOUR, 38);
  assert.equal(save.body.PORU010337F23.APPLY_HOUR_M, 8);
  assert.deepEqual(screen.refreshes, [true]);
  assert.deepEqual(screen.navigation, ['back']);
});

test('결재선·변경사유 입력 검증은 조회 없이 상신을 차단한다', async () => {
  const api = setup(detailResponses);
  const screen = api.screen('ROV010202', { source: { plan: planRow, confirmation: confirmationRow, viewer: applicant } });
  await screen.act('mount');
  await screen.act('setIsChange', true);
  api.calls.length = 0;
  await screen.act('handleSubmit');
  assert.equal(api.calls.length, 0);
  await screen.act('setIsChange', false);
  await screen.act('setApprovalLine', []);
  await screen.act('handleSubmit');
  assert.equal(api.calls.length, 0);
  assert.equal(screen.messages.length, 2);
  assert.equal(screen.refreshes.length, 0);
});

test('예정 필수 입력 검증은 추가 API를 호출하지 않는다', async () => {
  for (const invalid of ['approval', 'reason', 'date', 'range']) {
    const api = setup(detailResponses);
    const screen = api.screen('ROV010201');
    const plan = { ...screen.render().overtimeInfo, reason: 'Reason' };
    if (invalid === 'reason') plan.reason = ' ';
    if (invalid === 'date') plan.workDate = new Date(NaN);
    if (invalid === 'range') plan.end = plan.start;
    await screen.act('setOvertimeInfo', plan);
    if (invalid !== 'approval') await screen.act('setApprovalLine', [{ AP_EMP_ID: 'EMP2' }]);
    await screen.act('handleSubmit');
    assert.equal(api.calls.length, 0);
    assert.equal(screen.messages.length, 1);
  }
});

test('유효성 검사와 API 오류는 현재 언어로 표시한다', async () => {
  const api = setup(() => ({ TYPE: -1, MSG: 'Server error' }), 'EN');
  const screen = api.screen('ROV010201');
  await screen.act('handleSubmit');
  assert.equal(screen.messages[0].message, 'Please select an approval line.');
  await api.http.saveApproval('planned', {}, []);
  assert.deepEqual(api.actionAlerts, [{ title: 'Notice', message: 'Server error', buttons: [{ text: 'Confirm' }] }]);
});

test('처리 API는 OVT처럼 저장 오류는 알림창, 나머지 오류는 토스트로 알리고 응답을 반환한다', async () => {
  let response;
  const api = setup(() => response);
  const actions = ['planned', 'confirmed'].flatMap(kind => [
    ['saveApproval', [kind, {}, []]], ['recall', [kind, {}]], ['deleteMobile', [kind, {}]],
    ['recallForApprover', [kind, []]], ['approveForApprover', [kind, []]], ['refusalForApprover', [kind, []]],
  ]).concat([['cancelSchedule', [{}]]]);
  for (const type of [-1, 0, 1]) {
    response = { TYPE: type, MSG: 'Server message' };
    for (const [name, args] of actions) {
      api.actionAlerts.length = 0;
      api.actionMessages.length = 0;
      assert.strictEqual(await api.http[name](...args), response);
      assert.equal(api.actionAlerts.length, type === -1 && name === 'saveApproval' ? 1 : 0);
      assert.equal(api.actionMessages.length, type === -1 && name !== 'saveApproval' ? 1 : 0);
      if (api.actionAlerts.length) assert.deepEqual(api.actionAlerts[0], {
        title: '알림', message: response.MSG, buttons: [{ text: '확인' }],
      });
      if (api.actionMessages.length) assert.deepEqual(api.actionMessages[0], { message: response.MSG, type: 'error' });
    }
  }
  assert.equal(api.calls.length, actions.length * 3);
});

test('예정·확정 신청은 실패·빈 응답·통신 오류에 성공 처리하지 않고 재시도할 수 있다', async () => {
  for (const name of ['ROV010201', 'ROV010202']) {
    let response;
    const api = setup((service, method) => {
      if (method !== 'saveApproval') return detailResponses(service, method);
      if (response instanceof Error) throw response;
      return response;
    });
    const screen = api.screen(name, name === 'ROV010201' ? {} : { source: { plan: planRow, confirmation: confirmationRow, viewer: applicant } });
    await screen.act('mount');
    if (name === 'ROV010201') {
      await screen.act('setOvertimeInfo', { ...screen.render().overtimeInfo, reason: 'Support' });
      await screen.act('setApprovalLine', [{ AP_EMP_ID: 'EMP2' }]);
    }
    api.calls.length = 0;
    for (response of [{ TYPE: -1, MSG: 'Rejected' }, { TYPE: 0 }, {}, undefined, null, { TYPE: '1' }, new Error('Network error')]) {
      const state = await screen.act('handleSubmit');
      assert.equal(state.loading, false);
      assert.equal(state.submitPending.current, false);
      assert.equal(state.confirming, false);
      assert.deepEqual(screen.refreshes, []);
      assert.deepEqual(screen.navigation, []);
      assert.deepEqual(screen.timers, []);
    }
    assert.equal(api.calls.length, 7);
    assert.equal(api.actionAlerts.length, 1);
    assert.equal(screen.messages.filter(row => row.message === 'Rejected').length, 0);
    response = { TYPE: 1 };
    await screen.act('handleSubmit');
    assert.deepEqual(screen.refreshes, [true]);
    assert.deepEqual(screen.navigation, ['back']);
    assert.equal(screen.timers.length, 1);
  }
});

test('예정·확정 상세의 모든 처리는 TYPE 1일 때만 완료·갱신·뒤로 가기를 수행한다', async () => {
  const methods = {
    handleRecall: 'Collect', handleDelete: 'delete', handleCancelSchedule: 'cancel', handleReApprove: 'saveApproval',
    handleRecallForApprover: 'GCollect', handleApproveForApprover: 'GApproval', handleRefusalForApprover: 'GApprovalCancel',
  };
  for (const kind of ['planned', 'confirmed']) {
    for (const [handler, method] of Object.entries(methods)) {
      if (kind === 'confirmed' && method === 'cancel') continue;
      let response;
      const api = setup((service, calledMethod) => {
        if (calledMethod !== method) return detailResponses(service, calledMethod);
        if (response instanceof Error) throw response;
        return response;
      });
      const screen = api.screen('ROV010301', { source: { plan: planRow, confirmation: confirmationRow, viewer: applicant }, kind });
      await screen.act('mount');
      await screen.act('setIsVisibleModal', true);
      await screen.act('setRefusalReason', 'Reason');
      api.calls.length = 0;
      for (response of [{ TYPE: -1, MSG: 'Rejected' }, { TYPE: 0 }, {}, undefined, null, { TYPE: '1' }, new Error('Network error')]) {
        const state = await screen.act(handler);
        assert.equal(state.loading, false, kind + ':' + handler);
        assert.equal(state.submitPending.current, false);
        assert.equal(state.confirming, false);
        assert.equal(state.isVisibleModal, true);
        assert.equal(state.refusalReason, 'Reason');
        assert.deepEqual(screen.refreshes, []);
        assert.deepEqual(screen.navigation, []);
        assert.deepEqual(screen.timers, []);
      }
      assert.equal(api.calls.length, 7);
      assert.equal(api.actionAlerts.length + api.actionMessages.length, 1);
      assert.equal(screen.messages.filter(row => row.message === 'Rejected').length, 0);
      response = { TYPE: 1 };
      const state = await screen.act(handler);
      assert.deepEqual(screen.refreshes, [true]);
      assert.deepEqual(screen.navigation, ['back']);
      assert.equal(screen.timers.length, 1);
      assert.equal(state.isVisibleModal, false);
      assert.equal(state.refusalReason, '');
    }
  }
});

test('저장 API 실패 시 오류를 표시하고 현황 갱신·화면 이동을 하지 않는다', async () => {
  const api = setup((service, method) => method === 'saveApproval'
    ? { TYPE: -1, MSG: 'Status changed' } : detailResponses(service, method));
  const screen = api.screen('ROV010202', { source: { plan: planRow, confirmation: confirmationRow, viewer: applicant } });
  await screen.act('mount');
  api.calls.length = 0;
  await screen.act('handleSubmit');
  assert.deepEqual(api.calls.map(call => call.method), ['saveApproval']);
  assert.deepEqual(screen.messages, []);
  assert.equal(api.actionAlerts.length, 1);
  assert.equal(api.actionAlerts[0].message, 'Status changed');
  assert.equal(screen.refreshes.length, 0);
  assert.equal(screen.navigation.length, 0);
});

test('회수한 확정 신청의 재상신은 초기 조회한 결재선·계산 결과를 재사용한다', async () => {
  const saved = {
    ...confirmationRow, CONFIRM_JOB_NO: 'RC-1', AP_STATUS: 'W', CHANGE_CHECK: 'Y', RC_CHANGE_REASON: 'Correction',
    CONFIRM_NDS_DATE: '20261205', CONFIRM_NDS_TIME: '0900', CONFIRM_NDE_DATE: '20261205', CONFIRM_NDE_TIME: '1800',
    RC_HOUR: '8', RC_WEEK_HOUR: '20.5', RC_MONTH_HOUR: '38',
  };
  const api = setup((service, method) => service === 'PORU010337SVC' && method === 'get'
    ? { TYPE: 1, PORU010337G1: [saved] } : detailResponses(service, method));
  const screen = api.screen('ROV010301', { source: { plan: planRow, confirmation: saved, viewer: applicant }, kind: 'confirmed' });
  await screen.act('mount');
  assert.equal(api.calls.filter(call => call.method === 'getApproval33').length, 1);
  assert.equal(api.calls.filter(call => call.method === 'calTime').length, 0);
  api.calls.length = 0;
  await screen.act('handleReApprove');
  assert.deepEqual(api.calls.map(call => call.method), ['saveApproval']);
  assert.equal(api.calls[0].body.PORU010337F23.START_TIME, '0900');
  assert.equal(api.calls[0].body.PORU010337F23.CLOSING_TIME, '1800');
  assert.equal(api.calls[0].body.PORU010337F23.APPLY_MONTH_HOUR, 38);
  assert.deepEqual(api.calls[0].body.PORU010337G33.data, [{ AP_TYPE: 'AP', AP_EMP_ID: 'EMP2' }]);
});

test('getClearInfo는 사원정보만 조회하고 초기화의 다른 API를 호출하지 않는다', async () => {
  const api = setup(() => ({ TYPE: 1, PORU010336F23: [planRow] }));
  assert.deepEqual(await api.getClearInfo({ EMP_ID: applicant.employeeId }), planRow);
  assert.equal(api.calls.length, 1);
  assert.equal(api.calls[0].service, 'PORU010336SVC');
  assert.equal(api.calls[0].method, 'getClearInfo');
  assert.deepEqual(api.calls[0].body, { PORU010336F1: { EMP_ID: applicant.employeeId } });
});

test('Action은 준비된 DTO를 그대로 전송하고 계산 응답을 가공하지 않는다', async () => {
  const api = setup((service, method) => method === 'calTime'
    ? { TYPE: 1, PORU010337F1: [{ OVER_TIME: '2.5' }] }
    : { TYPE: 1 });
  const body = { EMP_ID: 'EMP1', ND_DATE: '20261205', REASON: ' Support ', XX_CHECK: 'Y' };
  const approvalLine = [{ AP_EMP_ID: 'EMP2' }];
  await api.http.saveApproval('planned', body, approvalLine);
  assert.equal(api.calls.length, 1);
  assert.deepEqual(api.calls[0].body, { PORU010336F23: body, PORU010336G33: { data: approvalLine } });
  const calculated = await api.http.calTime('confirmed', body);
  assert.deepEqual(calculated, { OVER_TIME: '2.5' });
  assert.equal(api.calls.length, 2);
  for (const method of ['getListM', 'getDetailM', 'getInfoM', 'getOtTotTimeDispYn']) {
    assert.equal(api.http[method], undefined);
  }
});

test('회수·삭제·취소·결재·반려는 처리 API만 한 번 호출한다', async () => {
  const methods = {
    handleRecall: 'Collect', handleDelete: 'delete', handleCancelSchedule: 'cancel',
    handleRecallForApprover: 'GCollect', handleApproveForApprover: 'GApproval', handleRefusalForApprover: 'GApprovalCancel',
    handleReApprove: 'saveApproval',
  };
  for (const kind of ['planned', 'confirmed']) {
    for (const [handler, method] of Object.entries(methods)) {
      if (kind === 'confirmed' && method === 'cancel') continue;
      const api = setup(detailResponses);
      const screen = api.screen('ROV010301', { source: { plan: planRow, confirmation: confirmationRow, viewer: applicant }, kind });
      await screen.act('mount');
      if (handler === 'handleRefusalForApprover') {
        await screen.act('setIsVisibleModal', true);
        await screen.act('setRefusalReason', ' Correction ');
      }
      api.calls.length = 0;
      await screen.act(handler);
      assert.deepEqual(api.calls.map(call => call.method), [method], kind + ':' + handler);
      const service = kind === 'planned' ? 'PORU010336' : 'PORU010337';
      assert.equal(api.calls[0].service, service + 'SVC');
      if (method === 'GApprovalCancel') assert.equal(api.calls[0].body[service + 'G1'].data[0].CANCEL_REMARKS, ' Correction ');
      assert.deepEqual(screen.refreshes, [true]);
      assert.deepEqual(screen.navigation, ['back']);
    }
  }
});

test('빈 반려사유와 처리 API 실패 시 갱신하거나 화면을 닫지 않는다', async () => {
  const api = setup((service, method) => method === 'GApprovalCancel'
    ? { TYPE: -1, MSG: 'Rejected' } : detailResponses(service, method));
  const screen = api.screen('ROV010301', { source: { plan: planRow, viewer: applicant }, kind: 'planned' });
  await screen.act('mount');
  api.calls.length = 0;
  await screen.act('setIsVisibleModal', true);
  await screen.act('handleRefusalForApprover');
  assert.equal(api.calls.length, 0);
  await screen.act('setRefusalReason', 'Reason');
  await screen.act('handleRefusalForApprover');
  assert.deepEqual(api.calls.map(call => call.method), ['GApprovalCancel']);
  assert.deepEqual(api.actionMessages, [{ message: 'Rejected', type: 'error' }]);
  assert.equal(screen.messages.length, 1); // 빈 반려사유 안내만 표시한다.
  assert.equal(screen.refreshes.length, 0);
  assert.equal(screen.navigation.length, 0);
});

// Compare the actual detail footer JSX with the corresponding OVT footer.
const ovtDetailButtons = (() => {
  const file = path.resolve(__dirname, '../src/screens/Overtime/OVT010301.tsx');
  const source = fs.readFileSync(file, 'utf8');
  const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const expressions = [];
  const visit = node => {
    if (ts.isJsxExpression(node) && node.expression?.getText(parsed).startsWith('dt?.EMP_ID &&')) expressions.push(node.expression.getText(parsed));
    ts.forEachChild(node, visit);
  };
  visit(parsed);
  assert.equal(expressions.length, 3);
  const env = {
    React: jsxReact, View: 'View', LVButton: 'LVButton', LVStyles: buttonStyles,
    Util: { isEmpty: value => value == null || value === '' }, trMsg: (id, fallback) => fallback,
    handleRecall() {}, handleDelete() {}, handleReApprove() {}, handleRecallForApprover() {}, handleApproveForApprover() {},
  };
  const code = ts.transpileModule('return [' + expressions.join(',') + '];', {
    compilerOptions: { target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React },
  }).outputText;
  const render = new Function('dt', 'empInfo', 'isNextApprover', 'canRecallForApprover', ...Object.keys(env), code);
  return (dt, next, recall) => elements(render(dt, { EMP_ID: 'EMP1' }, next, recall, ...Object.values(env)), 'LVButton');
})();

test('상세 버튼은 예정·확정 상태와 신청자·결재선 조합에서 OVT와 동일하다', async () => {
  const api = setup(detailResponses);
  const screen = api.screen('ROV010301', { source: { plan: planRow, viewer: applicant }, kind: 'planned' });
  await screen.act('setReady', true);
  for (const confirmed of [false, true]) {
    for (const ownerId of ['EMP1', 'OTHER', '']) {
      for (const status of ['', 'S', 'W', 'R', 'A']) {
        for (const role of ['none', 'next', 'previous']) {
          const lines = role === 'next' ? [{ LINE_ID: 1, AP_TYPE: 'AP', LINE_STATUS: 'C', APPROVAL_EMP_ID: 'EMP1' }]
            : role === 'previous' ? [{ LINE_ID: 1, AP_TYPE: 'AP', LINE_STATUS: 'A', APPROVAL_EMP_ID: 'EMP1' }] : [];
          const state = {
            planId: 'RW-1', confirmationId: confirmed ? 'RC-1' : undefined,
            planStatus: confirmed ? 'A' : status, confirmationStatus: confirmed ? status : undefined,
            plan: { applicant: {}, reason: '', remarks: '' }, hours: {}, approvalLine: [], approvalDisplayLine: lines,
            source: { plan: { ...planRow, EMP_ID: ownerId }, confirmation: { ...confirmationRow, EMP_ID: ownerId }, viewer: applicant },
          };
          await screen.act('setDt', state);
          const actual = elements(screen.view(), 'LVButton').map(node => [node.props.title, node.props.buttonStyle]);
          const expected = ovtDetailButtons({ EMP_ID: ownerId, AP_STATUS: state.planStatus, CONFIRM_JOB_NO: state.confirmationId, CONFIRM_P_STATUS: state.confirmationStatus }, role === 'next', role === 'previous')
            .map(node => [node.props.title, node.props.buttonStyle]);
          assert.deepEqual(actual, expected, JSON.stringify({ confirmed, ownerId, status, role }));
        }
      }
    }
  }
  assert.equal(api.calls.length, 0);
});

test('예정 완료 상세에는 예정취소만 표시하고 취소 확인 전에는 API를 호출하지 않는다', async () => {
  const api = setup(detailResponses);
  const screen = api.screen('ROV010301', { source: { plan: planRow, viewer: applicant }, kind: 'planned' }, false);
  await screen.act('mount');
  const buttons = elements(screen.view(), 'LVButton');
  assert.deepEqual(buttons.map(button => button.props.title), ['예정취소']);
  api.calls.length = 0;
  buttons[0].props.onPress();
  assert.equal(api.calls.length, 0);
  assert.equal(screen.alerts[0].title, '주의');
  assert.match(screen.alerts[0].message, /재신청 불가/);
  assert.deepEqual(screen.alerts[0].buttons.map(button => button.text), ['아니오', '예']);
  assert.equal(screen.alerts[0].buttons[0].onPress, undefined);
  screen.alerts[0].buttons[1].onPress();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(api.calls.map(call => call.method), ['cancel']);
});

test('상세 삭제는 OVT처럼 추가 확인창 없이 처리하고 반려 모달을 닫으면 사유를 비운다', async () => {
  const api = setup(detailResponses);
  const screen = api.screen('ROV010301', { source: { plan: planRow, viewer: applicant }, kind: 'planned' });
  await screen.act('mount');
  await screen.act('handleDelete');
  assert.equal(screen.alerts.length, 0);
  await screen.act('setIsVisibleModal', true);
  await screen.act('setRefusalReason', 'Draft');
  const modal = elements(screen.view(), 'LVModal')[0];
  assert.equal(modal.props.buttonText, undefined);
  const state = await screen.act('handleCloseRefusalModal');
  assert.equal(state.refusalReason, '');
  assert.equal(state.isVisibleModal, false);
});

test('예정·확정 신청 화면의 하단 동작은 각각 신청하기 하나다', async () => {
  const api = setup(detailResponses);
  for (const name of ['ROV010201', 'ROV010202']) {
    const screen = api.screen(name, { source: name === 'ROV010202' ? { plan: planRow, confirmation: confirmationRow, viewer: applicant } : undefined });
    await screen.act('mount');
    const buttons = elements(screen.view(), 'LVButton');
    assert.deepEqual(buttons.map(button => button.props.title), ['신청하기']);
    assert.equal(buttons[0].props.buttonStyle, buttonStyles.defaultButton);
  }
});

test('현황 카드의 확정신청은 OVT처럼 미확정 카드에만 한 번 표시한다', async () => {
  for (const confirmed of [false, true]) {
    const row = { ...confirmationRow, CONFIRM_JOB_NO: confirmed ? 'RC-1' : undefined, RC_HOUR: '8' };
    const api = setup(service => ({ TYPE: 1, [service.replace(/SVC$/, '') + 'G1']: service === 'PORU010336SVC' ? [planRow] : [row] }));
    const screen = api.screen('ROV010101');
    await screen.act('getList', from, to);
    const buttons = elements(screen.view(), 'LVButton');
    assert.deepEqual(buttons.map(button => button.props.title), confirmed ? ['시간외 보상 예정 신청하기'] : ['시간외 보상 예정 신청하기', '확정신청']);
    if (!confirmed) {
      buttons[1].props.onPress();
      assert.equal(screen.navigation[0].screen, 'ROV010202');
    }
  }
});

const referenceView = (name, values = {}, target = name) => {
  const file = path.resolve(__dirname, '../src/screens/Overtime', name + '.tsx');
  const parsed = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const declarations = parsed.statements.filter(ts.isVariableStatement).flatMap(node => [...node.declarationList.declarations]);
  const main = declarations.find(node => node.name.getText(parsed) === name);
  const env = {
    React: jsxReact, LVStyles: buttonStyles, styles: {}, icon: {}, Util: displayUtil,
    useLanguageVersion() {}, dayjs: require('dayjs'),
    trMsg: (id, fallback, params) => fallback.replace(/\{(\w+)\}/g, (match, key) => params?.[key] ?? match),
    loading: false, confirming: false, refreshing: false, isVisibleModal: false, isChange: false, showStats: true,
    isNextApprover: false, canRecallForApprover: false, changeReason: '', refusalReason: '', dt: {},
    approvalLine: [], accumulatedHours: {}, otHours: {}, overtimeInfo: {}, empInfo: { EMP_ID: 'EMP1' },
    overtimeTypeList: [{ HQCODE: 'T', HQNAME: '시간외 보상' }], selectedType: { HQCODE: 'T' },
    fromDateTime: new Date(2026, 11, 5, 8), toDateTime: new Date(2026, 11, 5, 17),
    ...values,
  };
  const names = node => {
    if (ts.isIdentifier(node)) { if (!(node.text in env)) env[node.text] = () => {}; }
    else if (ts.isObjectBindingPattern(node) || ts.isArrayBindingPattern(node)) node.elements.forEach(child => { if (ts.isBindingElement(child)) names(child.name); });
  };
  main.initializer.body.statements.filter(ts.isVariableStatement).forEach(node => node.declarationList.declarations.forEach(node => names(node.name)));
  const visitTags = node => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const name = node.tagName.getText(parsed);
      if (/^[A-Za-z]+$/.test(name) && !(name in env)) env[name] = name;
    }
    ts.forEachChild(node, visitTags);
  };
  visitTags(parsed);
  for (const node of declarations) {
    const componentName = node.name.getText(parsed);
    if (!ts.isArrowFunction(node.initializer) || componentName === name) continue;
    const result = node.initializer.body.statements?.find(ts.isReturnStatement);
    if (!result) continue;
    let expression = result.expression;
    while (expression && ts.isParenthesizedExpression(expression)) expression = expression.expression;
    if (!expression || !(ts.isJsxElement(expression) || ts.isJsxFragment(expression))) continue;
    const code = ts.transpileModule('const ' + node.getText(parsed) + ';\nreturn ' + componentName + ';', { compilerOptions: { target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React } }).outputText;
    const entries = Object.entries(env).filter(([key]) => key !== componentName);
    env[componentName] = new Function(...entries.map(([key]) => key), code)(...entries.map(([, value]) => value));
  }
  if (target !== name) return env[target](values);
  const result = main.initializer.body.statements.find(ts.isReturnStatement);
  const code = ts.transpileModule(result.getText(parsed), { compilerOptions: { target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React } }).outputText;
  return new Function(...Object.keys(env), code)(...Object.values(env));
};

const textContent = node => {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textContent).join('');
  if (typeof node.type === 'function') return textContent(node.type({ ...node.props, children: node.children }));
  return textContent(node.children) + textContent(node.props?.children);
};
const formMetadata = view => elements(view, 'LVFormOfContents').map(form => ({
  title: form.props.title,
  text: textContent(form),
  inputs: elements(form, 'Input').map(input => ({
    placeholder: input.props.placeholder, maxLength: input.props.maxLength, multiline: input.props.multiline,
    value: input.props.value ?? '', size: input.props.size,
  })),
  dates: elements(form, 'LVDateTimePicker').map(input => input.props.date?.getTime()),
  kinds: elements(form, 'LVChip').map(chip => ({ content: chip.props.content, title: chip.props.title, code: chip.props.code })),
  approvalInputs: elements(form, 'LVApprLineForm').length,
  approvalDisplays: elements(form, 'LVApprLine').map(line => line.props.data),
}));

test('예정 기본 입력 항목은 OVT와 동일하며 보상 전용 조출포함 체크박스를 표시한다', async () => {
  const api = setup(detailResponses);
  const screen = api.screen('ROV010201');
  for (const populated of [false, true]) {
    if (populated) await screen.act('mount');
    const state = screen.render();
    const expected = referenceView('OVT010201', {
      fromDateTime: state.overtimeInfo.start, toDateTime: state.overtimeInfo.end,
      overtimeInfo: { REASON: state.overtimeInfo.reason },
      accumulatedHours: { NC_WEEK_HOUR: state.accumulatedHours.week, NC_MONTH_HOUR: state.accumulatedHours.month },
    });
    assert.deepEqual(formMetadata(screen.view()).filter(row => row.title !== '비고'), formMetadata(expected));
    assert.deepEqual(elements(screen.view(), 'LVCheckBox').map(node => [node.props.label, node.props.value]), [['조출포함', state.overtimeInfo.includeEarly]]);
  }
});

test('확정 입력 항목·시간 표시·누적시간은 시간 변경 전후 OVT와 동일하다', async () => {
  const api = setup(detailResponses);
  const screen = api.screen('ROV010202', { source: { plan: planRow, confirmation: confirmationRow, viewer: applicant } });
  await screen.act('mount');
  for (const isChange of [false, true]) {
    await screen.act('setIsChange', isChange);
    await screen.act('setChangeReason', isChange ? 'Correction' : '');
    const state = screen.render();
    const expected = referenceView('OVT010202', {
      dt: { JOB_NO: 'RW-1', ND_TYPE_NM: '시간외 보상', REASON: planRow.REASON,
        ...confirmationRow, ND_DATE: confirmationRow.APPLY_START_DATE, START_TIME: confirmationRow.APPLY_START_TIME,
        CLOSING_DATE: confirmationRow.APPLY_END_DATE, CLOSING_TIME: confirmationRow.APPLY_END_TIME, AP_STATUS: 'A', AP_STATUS_NAME: planRow.AP_STATUS_NAME },
      fromDateTime: state.fromDateTime, toDateTime: state.toDateTime, isChange, changeReason: state.changeReason,
      accumulatedHours: { NC_WEEK_HOUR: 12.5, NC_MONTH_HOUR: 30 }, otHours: { OVER_TIME: 8 },
      planSDateTime: displayUtil.convertDateTime(planRow.ND_DATE, planRow.START_TIME), planEDateTime: displayUtil.convertDateTime(planRow.CLOSING_DATE, planRow.CLOSING_TIME),
    });
    assert.deepEqual(formMetadata(screen.view()).filter(row => row.title !== '평일/휴일'), formMetadata(expected));
    assert.deepEqual(elements(screen.view(), 'LVCheckBox').map(node => [node.props.label, node.props.value]), elements(expected, 'LVCheckBox').map(node => [node.props.label, node.props.value]));
    assert.equal(elements(screen.view(), 'Input').length, isChange ? 1 : 0);
  }
});

test('상세 항목·확정 정보·수정 표시·빈 결재선은 상태별로 OVT와 동일하다', async () => {
  for (const confirmed of [false, true]) for (const status of ['W', 'S', 'R', 'A']) for (const changed of [false, true]) {
    const plan = { ...planRow, AP_STATUS: confirmed ? 'A' : status, DEPT_NAME: 'Development' };
    const row = { ...confirmationRow, CONFIRM_JOB_NO: confirmed ? 'RC-1' : undefined, AP_STATUS: status,
      RC_HOUR: '8', RC_WEEK_HOUR: '20.5', RC_MONTH_HOUR: '38', RC_CHANGE_REASON: changed ? 'Correction' : '',
      CONFIRM_NDS_DATE: '20261205', CONFIRM_NDS_TIME: '0844', CONFIRM_NDE_DATE: '20261205', CONFIRM_NDE_TIME: '1707' };
    const api = setup((service, method) => method === 'get' && service !== 'PORU010399SVC'
      ? { TYPE: 1, [service.replace(/SVC$/, '') + 'G1']: service === 'PORU010336SVC' ? [plan] : [row] } : detailResponses(service, method));
    const screen = api.screen('ROV010301', { source: { plan, confirmation: row, viewer: applicant }, kind: confirmed ? 'confirmed' : 'planned' });
    await screen.act('mount');
    const expected = referenceView('OVT010301', {
      dt: { ...plan, CONFIRM_JOB_NO: row.CONFIRM_JOB_NO, CONFIRM_P_STATUS: row.AP_STATUS,
        CONFIRM_P_STATUS_NAME: row.AP_STATUS_NAME, ND_TYPE_NM: '시간외 보상', NC_HOUR: row.RC_HOUR,
        NC_WEEK_HOUR: confirmed ? row.RC_WEEK_HOUR : undefined, NC_MONTH_HOUR: confirmed ? row.RC_MONTH_HOUR : undefined,
        NC_CHANGE_REASON: row.RC_CHANGE_REASON, APPR_LINE_DISP: [] },
      accumulatedHours: { NC_WEEK_HOUR: 12.5, NC_MONTH_HOUR: 30 },
      planSDateTime: displayUtil.convertDateTime(plan.ND_DATE, plan.START_TIME), planEDateTime: displayUtil.convertDateTime(plan.CLOSING_DATE, plan.CLOSING_TIME),
      confirmSDateTime: displayUtil.convertDateTime(row.CONFIRM_NDS_DATE, row.CONFIRM_NDS_TIME), confirmEDateTime: displayUtil.convertDateTime(row.CONFIRM_NDE_DATE, row.CONFIRM_NDE_TIME),
    });
    assert.deepEqual(formMetadata(screen.view()).filter(row => !['비고', '평일/휴일'].includes(row.title)), formMetadata(expected), JSON.stringify({ confirmed, status, changed }));
    assert.equal(elements(screen.view(), 'LVApprLine').length, 0);
  }
});

test('저장·결재 처리 중 로딩과 성공 후 완료 표시는 OVT와 같은 단계로 전환한다', async () => {
  for (const name of ['ROV010201', 'ROV010202', 'ROV010301']) {
    let finish;
    const api = setup((service, method) => ['saveApproval', 'Collect'].includes(method)
      ? new Promise(resolve => { finish = resolve; }) : detailResponses(service, method));
    const screen = api.screen(name, { source: name === 'ROV010201' ? undefined : { plan: planRow, confirmation: confirmationRow, viewer: applicant }, kind: 'planned' }, true, false);
    await screen.act('mount');
    if (name === 'ROV010201') {
      await screen.act('setOvertimeInfo', { ...screen.render().overtimeInfo, reason: 'Support' });
      await screen.act('setApprovalLine', [{ AP_EMP_ID: 'EMP2' }]);
    }
    const pending = screen.render()[name === 'ROV010301' ? 'handleRecall' : 'handleSubmit']();
    assert.equal(elements(screen.view(), 'LVLoadingIndicator').length, 1);
    assert.equal(elements(screen.view(), 'LVConfirmIndicator').length, 0);
    finish({ TYPE: 1 });
    await pending;
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(elements(screen.view(), 'LVLoadingIndicator').length, 0);
    assert.equal(elements(screen.view(), 'LVConfirmIndicator').length, 1);
    assert.equal(screen.navigation.length, 0);
    assert.equal(screen.timers[0].delay, 1200);
    screen.timers[0].callback();
    assert.deepEqual(screen.navigation, ['back']);
  }
});

test('현황 합계는 OVT와 같은 정수·빈 값 표시를 사용한다', async () => {
  const api = setup(detailResponses);
  const screen = api.screen('ROV010101');
  for (const hours of [undefined, 0, 12.9]) {
    await screen.act('setStats', { TOTAL_HOURS: hours });
    const actual = textContent(elements(screen.view(), 'View').find(node => textContent(node).startsWith('총 보상 ')));
    const expected = textContent(referenceView('OVT010101', { stats: { TOTAL_HOURS: hours } }, 'LayoutOfStats')).replace('총 연장 ', '총 보상 ');
    assert.equal(actual, expected);
  }
});

test('현황 카드의 예정·확정 상태와 날짜 문구는 OVT와 동일하다', async () => {
  for (const confirmed of [false, true]) for (const nextDay of [false, true]) {
    const plan = { ...planRow, CLOSING_DATE: nextDay ? '20261206' : '20261205' };
    const row = { ...confirmationRow, CONFIRM_JOB_NO: confirmed ? 'RC-1' : undefined,
      CONFIRM_NDS_DATE: '20261205', CONFIRM_NDS_TIME: '0844', CONFIRM_NDE_DATE: nextDay ? '20261206' : '20261205', CONFIRM_NDE_TIME: '1707' };
    const api = setup(service => ({ TYPE: 1, [service.replace(/SVC$/, '') + 'G1']: service === 'PORU010336SVC' ? [plan] : [row] }));
    const screen = api.screen('ROV010101');
    await screen.act('getList', from, to);
    const actual = elements(screen.view(), 'LVCard')[0].props.contents;
    const expected = referenceView('OVT010101', { elem: { ...plan, ND_TYPE_NM: '시간외 보상', CONFIRM_JOB_NO: row.CONFIRM_JOB_NO,
      CONFIRM_NDS_DATE: row.CONFIRM_NDS_DATE, CONFIRM_NDS_TIME: row.CONFIRM_NDS_TIME, CONFIRM_NDE_DATE: row.CONFIRM_NDE_DATE, CONFIRM_NDE_TIME: row.CONFIRM_NDE_TIME,
      CONFIRM_P_STATUS: row.AP_STATUS, CONFIRM_P_STATUS_NAME: row.AP_STATUS_NAME }, onConfReq() {} }, 'DocuPreviewContent');
    assert.equal(textContent(actual), textContent(expected));
    assert.deepEqual(elements(actual, 'LVChip').map(node => [node.props.title, node.props.code]), elements(expected, 'LVChip').map(node => [node.props.title, node.props.code]));
  }
});

test('예정 상세의 최초 조회·새로고침은 보상 확정 서비스를 호출하지 않는다', async () => {
  const api = setup((service, method) => {
    if (service === 'PORU010337SVC') throw new Error('Unexpected confirmation request');
    return detailResponses(service, method);
  });
  const screen = api.screen('ROV010301', { source: { plan: planRow, confirmation: confirmationRow, viewer: applicant }, kind: 'planned' });
  for (const handler of ['mount', 'handleRefresh']) {
    api.calls.length = 0;
    const state = await screen.act(handler);
    assert.deepEqual(api.calls.filter(call => call.method === 'get').map(call => call.service), ['PORU010336SVC', 'PORU010399SVC']);
    assert.ok(api.calls.every(call => call.service !== 'PORU010337SVC'));
    assert.equal(state.ready, true);
    assert.equal(state.dt.planId, planRow.JOB_NO);
    assert.equal(state.dt.confirmationId, undefined);
    assert.deepEqual(state.dt.hours, { week: 12.5, month: 30 });
    assert.deepEqual(elements(screen.view(), 'LVButton').map(node => node.props.title), ['예정취소']);
  }
  assert.equal(screen.messages.length, 0);
});

test('확정 상세는 예정·확정 정보를 함께 조회한다', async () => {
  const api = setup(detailResponses);
  const screen = api.screen('ROV010301', { source: { plan: planRow, confirmation: confirmationRow, viewer: applicant }, kind: 'confirmed' });
  const state = await screen.act('mount');
  assert.deepEqual(api.calls.filter(call => call.method === 'get' && call.service !== 'PORU010399SVC').map(call => call.service), ['PORU010337SVC', 'PORU010336SVC']);
  assert.equal(state.ready, true);
  assert.deepEqual(state.dt.hours, { week: 12.5, month: 30, requested: 8, weekTotal: 20.5, monthTotal: 38 });
});

test('getDashboardM의 RW·RC 응답은 건수·상태·문서종류 필터와 상세 진입까지 연결된다', async () => {
  const documents = ['RW', 'RC'].flatMap(type => [
    ['S', 'M'], ['S', 'I'], ['A', 'I'], ['R', 'I'],
  ].map(([status, step], index) => ({
    RQ_TYPE: type, RQ_TYPE_NAME: type === 'RW' ? '시간외 보상 예정' : '시간외 보상 확정',
    JOB_NO: `Q${type}-${index}`, APPROVAL_NO: `AP-${type}-${index}`,
    COMPANY_CODE: 'CLIENT', RQ_EMP_ID: 'REQUESTER', RQ_EMP_NAME: 'Applicant', RQ_DATE: '20261210',
    AP_STATUS: status, STEP: step, END_CNT: 4, MY_CNT: 2, IN_CNT: 2,
  })));
  const pending = [{ LINE_ID: 1, AP_TYPE: 'AP', LINE_STATUS: 'C', APPROVAL_EMP_ID: 'EMP1' }];
  const api = setup((service, method, body) => {
    if (service === 'COM050101SVC') return { TYPE: 1, data: [
      { HQCODE: 'RC', HQNAME: '시간외 보상 확정' }, { HQCODE: 'OTHER', HQNAME: 'Unsupported' },
      { HQCODE: 'RW', HQNAME: '시간외 보상 예정' },
    ] };
    if (service === 'PORU010104SVC') {
      assert.equal(method, 'getDashboardM');
      assert.deepEqual(body.PORU010104F1.S_RQ_TYPE_MULTI, ['VA', 'ND', 'NC', 'VU', 'VS', 'CT', 'RW', 'RC']);
      assert.equal(body.PORU010104F1.RQ_TYPE_LIST, undefined);
      assert.equal(body.PORU010104F1.SS_EMP_ID, 'EMP1');
      return { TYPE: 1, PORU010104G1: documents };
    }
    if (method === 'get' && service === 'PORU010336SVC') {
      assert.equal(body.PORU010336F1.S_EMP_ID, 'REQUESTER');
      assert.equal(body.PORU010336F1.SS_EMP_ID, 'EMP1');
      return { TYPE: 1, PORU010336G1: [
        { ...planRow, COMPANY_CODE: 'CLIENT', EMP_ID: 'REQUESTER', JOB_NO: 'QRW-0', AP_STATUS: 'S' },
        { ...planRow, COMPANY_CODE: 'CLIENT', EMP_ID: 'REQUESTER', JOB_NO: 'QRW-PARENT', AP_STATUS: 'A' },
      ] };
    }
    if (method === 'get' && service === 'PORU010337SVC') {
      assert.equal(body.PORU010337F1.S_EMP_ID, 'REQUESTER');
      assert.equal(body.PORU010337F1.SS_EMP_ID, 'EMP1');
      return { TYPE: 1, PORU010337G1: [{
        ...confirmationRow, COMPANY_CODE: 'CLIENT', EMP_ID: 'REQUESTER', JOB_NO: 'QRW-PARENT',
        CONFIRM_JOB_NO: 'QRC-0', CONFIRM_APPROVAL_NO: 'AP-RC-0', AP_STATUS: 'S',
        RC_HOUR: 8, RC_WEEK_HOUR: 20, RC_MONTH_HOUR: 30,
      }] };
    }
    if (service === 'PORU010399SVC') return { TYPE: 1, PORU010399G1: pending };
    return detailResponses(service, method);
  });
  const dashboard = api.screen('APR010101');
  let state = await dashboard.act('mount');
  assert.deepEqual(state.apprFilter.map(row => row.HQCODE), ['ALL', 'RW', 'RC']);
  assert.deepEqual(api.calls.map(call => call.method), ['getCode', 'getDashboardM']);
  const flatList = elements(dashboard.view(), 'FlatList')[0];
  const cards = elements(flatList.props.ListHeaderComponent, 'LVCard');
  assert.deepEqual(cards.map(card => card.props.value), [4, 2, 2]);
  for (const [card, count] of [['complete', 4], ['pending', 2], ['progress', 2]]) {
    await dashboard.act('toggleCard', card);
    state = await dashboard.act('handleApprTypeChange', 'ALL');
    assert.equal(state.filteredList.length, count);
    assert.equal(elements(dashboard.view(), 'FlatList')[0].props.data.length, count);
    for (const type of ['RW', 'RC']) {
      state = await dashboard.act('handleApprTypeChange', type);
      assert.equal(state.filteredList.length, count / 2);
      assert.ok(state.filteredList.every(row => row.RQ_TYPE === type));
    }
  }
  assert.equal(api.calls.length, 2, '카드·문서종류 필터는 서버를 다시 조회하지 않는다');
  await dashboard.act('toggleCard', 'pending');
  state = await dashboard.act('handleApprTypeChange', 'ALL');
  for (const row of state.visibleList) {
    const card = elements(dashboard.view(), 'FlatList')[0].props.renderItem({ item: row });
    const texts = elements(card.props.contents, 'Text').flatMap(node => node.children);
    for (const text of [row.RQ_TYPE_NAME, row.JOB_NO, row.RQ_EMP_NAME]) assert.ok(texts.includes(text));
    card.props.onPress();
    const route = dashboard.navigation.at(-1);
    assert.equal(route.screen, 'ROV010301');
    assert.deepEqual(route.params, row);
    api.calls.length = 0;
    const detail = api.screen(route.screen, route.params);
    const result = await detail.act('mount');
    assert.equal(result.ready, true);
    assert.equal(result.kind, row.RQ_TYPE === 'RW' ? 'planned' : 'confirmed');
    assert.equal(result.dt.source.viewer.employeeId, 'EMP1');
    assert.equal(result.dt.source.plan.EMP_ID, 'REQUESTER');
    assert.equal(row.RQ_TYPE === 'RW' ? result.dt.planId : result.dt.confirmationId, row.JOB_NO);
    assert.deepEqual(elements(detail.view(), 'LVButton').map(button => button.props.title), ['반려', '결재']);
    assert.deepEqual(api.calls.filter(call => call.method === 'get' && call.service !== 'PORU010399SVC').map(call => call.service),
      row.RQ_TYPE === 'RW' ? ['PORU010336SVC'] : ['PORU010337SVC', 'PORU010336SVC']);
    assert.deepEqual(detail.messages, []);
  }
  // 현재 RootNavigator가 사용하는 HomeNavigator에 목록과 상세 경로가 등록되어 있어야 한다.
  const navigatorFile = path.resolve(__dirname, '../src/navigation/HomeNavigator.tsx');
  const navigator = ts.createSourceFile(navigatorFile, fs.readFileSync(navigatorFile, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const routes = [];
  const visit = node => {
    if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(navigator) === 'Stack.Screen') {
      const attributes = Object.fromEntries(node.attributes.properties.filter(ts.isJsxAttribute)
        .map(attribute => [attribute.name.getText(navigator), attribute.initializer]));
      routes.push([attributes.name?.text, attributes.component?.expression?.getText(navigator)]);
    }
    ts.forEachChild(node, visit);
  };
  visit(navigator);
  assert.ok(routes.some(([name, component]) => name === 'APR010101' && component === name));
  assert.ok(routes.some(([name, component]) => name === 'ROV010301' && component === name));
});

test('결재 현황 RW 행으로 진입하면 신청자 조회와 결재자 계정을 구분한다', async () => {
  const plan = { ...planRow, COMPANY_CODE: 'CLIENT', EMP_ID: 'REQUESTER', JOB_NO: 'RW-APPROVAL', AP_STATUS: 'S', ND_DATE: '20261208', CLOSING_DATE: '20261208' };
  const pending = [{ LINE_ID: 1, AP_TYPE: 'AP', LINE_STATUS: 'C', APPROVAL_EMP_ID: 'EMP1' }];
  const api = setup((service, method, body) => {
    assert.notEqual(service, 'PORU010337SVC');
    if (service === 'PORU010336SVC' && method === 'get') {
      assert.equal(body.PORU010336F1.S_COMPANY_CODE, 'CLIENT');
      assert.equal(body.PORU010336F1.S_EMP_ID, 'REQUESTER');
      assert.equal(body.PORU010336F1.SS_COMPANY_CODE, 'TEST');
      assert.equal(body.PORU010336F1.SS_EMP_ID, 'EMP1');
      assert.equal(body.PORU010336F1.DATE_GUBUN, 'REQ_DATE');
      assert.equal(body.PORU010336F1.S_ADD_DATE_FROM, '20261205');
      return { TYPE: 1, PORU010336G1: [plan] };
    }
    if (service === 'PORU010399SVC') return { TYPE: 1, PORU010399G1: pending };
    return detailResponses(service, method);
  });
  const screen = api.screen('ROV010301', {
    RQ_TYPE: 'RW', JOB_NO: plan.JOB_NO, COMPANY_CODE: 'CLIENT', RQ_EMP_ID: 'REQUESTER', EMP_ID: 'EMP1', RQ_DATE: '20261205',
  });
  assert.doesNotThrow(() => screen.view());
  const state = await screen.act('mount');
  assert.equal(state.ready, true);
  assert.equal(state.kind, 'planned');
  assert.equal(state.dt.planId, plan.JOB_NO);
  assert.equal(state.dt.source.viewer.employeeId, 'EMP1');
  assert.equal(state.dt.source.plan.EMP_ID, 'REQUESTER');
  const buttons = elements(screen.view(), 'LVButton');
  assert.deepEqual(buttons.map(button => button.props.title), ['반려', '결재']);
  api.calls.length = 0;
  buttons[1].props.onPress();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(api.calls.map(call => [call.service, call.method]), [['PORU010336SVC', 'GApproval']]);
  assert.equal(api.calls[0].body.PORU010336G1.data[0].EMP_ID, 'REQUESTER');
  assert.equal(api.calls[0].body.PORU010336G1.data[0].SS_EMP_ID, 'EMP1');
  assert.equal(api.calls[0].body.PORU010336G1.data[0].COMPANY_CODE, 'CLIENT');
  assert.equal(screen.messages.length, 0);
});

test('결재 현황 RC 문서번호로 확정을 찾고 근무일로 원 예정 정보를 조회한다', async () => {
  const plan = { ...planRow, COMPANY_CODE: 'CLIENT', EMP_ID: 'REQUESTER', JOB_NO: 'RW-PARENT', APPROVAL_NO: 'AP-PLAN', ND_DATE: '20261208', CLOSING_DATE: '20261208' };
  const saved = { ...confirmationRow, ...plan, CONFIRM_JOB_NO: 'RC-TARGET', CONFIRM_APPROVAL_NO: 'AP-CONFIRM', AP_STATUS: 'S',
    RC_HOUR: '8', RC_WEEK_HOUR: '20.5', RC_MONTH_HOUR: '38', CONFIRM_NDS_DATE: '20261208', CONFIRM_NDS_TIME: '0844',
    CONFIRM_NDE_DATE: '20261208', CONFIRM_NDE_TIME: '1707' };
  const pending = [{ LINE_ID: 1, AP_TYPE: 'AP', LINE_STATUS: 'C', APPROVAL_EMP_ID: 'EMP1' }];
  for (const document of [
    { RQ_TYPE: 'RC', JOB_NO: 'RC-TARGET' },
    { RQ_TYPE: 'RC', JOB_NO: 'RW-PARENT', CONFIRM_JOB_NO: 'RC-TARGET' },
    { JOB_NO: 'RC-TARGET' },
  ]) {
    const api = setup((service, method, body) => {
      if (service === 'PORU010337SVC' && method === 'get') {
        assert.equal(body.PORU010337F1.S_EMP_ID, 'REQUESTER');
        assert.equal(body.PORU010337F1.SS_EMP_ID, 'EMP1');
        assert.equal(body.PORU010337F1.DATE_GUBUN, 'REQ_DATE');
        assert.equal(body.PORU010337F1.S_ADD_DATE_FROM, '20261210');
        return { TYPE: 1, PORU010337G1: [{ ...saved, JOB_NO: 'RW-OTHER', CONFIRM_JOB_NO: 'RC-OTHER' }, saved] };
      }
      if (service === 'PORU010336SVC' && method === 'get') {
        assert.equal(body.PORU010336F1.DATE_GUBUN, 'OT_DATE');
        assert.equal(body.PORU010336F1.S_ADD_DATE_FROM, '20261208');
        assert.equal(body.PORU010336F1.S_ADD_DATE_TO, '20261208');
        assert.equal(body.PORU010336F1.S_EMP_ID, 'REQUESTER');
        return { TYPE: 1, PORU010336G1: [plan] };
      }
      if (service === 'PORU010399SVC') {
        assert.equal(body.PORU010399F1.JOB_NO, 'RC-TARGET');
        assert.equal(body.PORU010399F1.APPROVAL_NO, 'AP-CONFIRM');
        return { TYPE: 1, PORU010399G1: pending };
      }
      return detailResponses(service, method);
    });
    const screen = api.screen('ROV010301', { ...document, COMPANY_CODE: 'CLIENT', RQ_EMP_ID: 'REQUESTER', RQ_DATE: '20261210' });
    assert.doesNotThrow(() => screen.view());
    const state = await screen.act('mount');
    assert.equal(state.ready, true);
    assert.equal(state.kind, 'confirmed');
    assert.equal(state.dt.planId, 'RW-PARENT');
    assert.equal(state.dt.confirmationId, 'RC-TARGET');
    assert.equal(state.dt.planStatus, 'A');
    assert.deepEqual(elements(screen.view(), 'LVButton').map(button => button.props.title), ['반려', '결재']);
    assert.deepEqual(api.calls.filter(call => call.method === 'get' && call.service !== 'PORU010399SVC').map(call => call.service), ['PORU010337SVC', 'PORU010336SVC']);
    api.calls.length = 0;
    elements(screen.view(), 'LVButton')[0].props.onPress();
    await screen.act('setRefusalReason', 'Correction needed');
    elements(screen.view(), 'LVModal')[0].props.onOk();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(api.calls.map(call => [call.service, call.method]), [['PORU010337SVC', 'GApprovalCancel']]);
    const body = api.calls[0].body.PORU010337G1.data[0];
    assert.equal(body.CONFIRM_JOB_NO, 'RC-TARGET');
    assert.equal(body.EMP_ID, 'REQUESTER');
    assert.equal(body.SS_EMP_ID, 'EMP1');
    assert.equal(body.CANCEL_REMARKS, 'Correction needed');
    assert.equal(screen.messages.length, 0);
  }
});

test('현황의 source 형식으로 다른 신청자 문서를 열어도 결재자를 조회 대상으로 쓰지 않는다', async () => {
  const plan = { ...planRow, EMP_ID: 'REQUESTER', AP_STATUS: 'S' };
  const api = setup((service, method, body) => {
    if (service === 'PORU010336SVC' && method === 'get') {
      assert.equal(body.PORU010336F1.S_EMP_ID, 'REQUESTER');
      assert.equal(body.PORU010336F1.SS_EMP_ID, 'EMP1');
      assert.equal(body.PORU010336F1.DATE_GUBUN, 'OT_DATE');
      return { TYPE: 1, PORU010336G1: [plan] };
    }
    return detailResponses(service, method);
  });
  const screen = api.screen('ROV010301', { source: { plan, viewer: applicant }, kind: 'planned' });
  const state = await screen.act('mount');
  assert.equal(state.ready, true);
  assert.equal(screen.messages.length, 0);
});


test('목록 응답에 ND_TYPE이 없어도 보상 결재 행에는 T를 전달한다', async () => {
  const documents = [
    { kind: 'planned', params: { JOB_NO: 'QRW00001' } },
    { kind: 'confirmed', params: { JOB_NO: 'QRC00001' } },
    { kind: 'confirmed', params: { JOB_NO: 'QRW00001', CONFIRM_JOB_NO: 'QRC00001' } },
  ];
  for (const { kind, params } of documents) for (const missing of [undefined, null, '']) {
    const plan = { ...planRow, JOB_NO: 'QRW00001', COMPANY_CODE: 'CLIENT', EMP_ID: 'REQUESTER',
      AP_STATUS: kind === 'planned' ? 'S' : 'A', APPROVAL_NO: 'AP-PLAN' };
    const saved = { ...confirmationRow, ...plan, CONFIRM_JOB_NO: 'QRC00001', CONFIRM_APPROVAL_NO: 'AP-CONFIRM', AP_STATUS: 'S',
      RC_HOUR: '8', RC_WEEK_HOUR: '20.5', RC_MONTH_HOUR: '38' };
    delete plan.ND_TYPE;
    delete saved.ND_TYPE;
    if (missing !== undefined) { plan.ND_TYPE = missing; saved.ND_TYPE = missing; }
    const api = setup((service, method, body) => {
      if (service === 'PORU010336SVC' && method === 'get') return { TYPE: 1, PORU010336G1: [plan] };
      if (service === 'PORU010337SVC' && method === 'get') return { TYPE: 1, PORU010337G1: [saved] };
      if (service === 'PORU010399SVC') return { TYPE: 1, PORU010399G1: [{ LINE_ID: 1, AP_TYPE: 'AP', LINE_STATUS: 'C', APPROVAL_EMP_ID: 'EMP1' }] };
      if (method === 'GApproval') {
        const prefix = kind === 'planned' ? 'PORU010336' : 'PORU010337';
        assert.equal(service, prefix + 'SVC');
        const row = body[prefix + 'G1'].data[0];
        // PORU010336SVC.GApproval의 근태 조회 WHERE_KEY에 해당한다.
        const keys = { COMPANY_CODE: row.COMPANY_CODE, EMP_ID: row.EMP_ID, ND_TYPE: row.ND_TYPE, WORK_DATE: row.ND_DATE };
        if (keys.ND_TYPE == null || keys.ND_TYPE === '') return { TYPE: -1, MSG: 'NO Param Data From WHERE_KEY : ND_TYPE' };
        assert.deepEqual(keys, { COMPANY_CODE: 'CLIENT', EMP_ID: 'REQUESTER', ND_TYPE: 'T', WORK_DATE: '20261205' });
        assert.equal(row.JOB_NO, 'QRW00001');
        if (kind === 'confirmed') {
          assert.equal(row.CONFIRM_JOB_NO, 'QRC00001');
          assert.equal(row.CONFIRM_APPROVAL_NO, 'AP-CONFIRM');
        } else {
          assert.equal(row.APPROVAL_NO, 'AP-PLAN');
        }
        assert.equal(row.SS_EMP_ID, 'EMP1');
        return { TYPE: 1 };
      }
      return detailResponses(service, method);
    });
    // OVT의 문서번호 판별처럼 QRW/QRC 접두어와 확정번호로 구분한다.
    const screen = api.screen('ROV010301', { ...params, COMPANY_CODE: 'CLIENT', RQ_EMP_ID: 'REQUESTER', RQ_DATE: '20261216' });
    const state = await screen.act('mount');
    assert.equal(state.kind, kind);
    assert.equal(state.ready, true);
    assert.equal(state.dt.source.plan.ND_TYPE, 'T');
    assert.equal(plan.ND_TYPE, missing);
    assert.equal(saved.ND_TYPE, missing);
    if (kind === 'confirmed') assert.equal(state.dt.source.confirmation.ND_TYPE, 'T');
    api.calls.length = 0;
    elements(screen.view(), 'LVButton').find(button => button.props.title === '결재').props.onPress();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(api.calls.map(call => call.method), ['GApproval']);
    assert.deepEqual(screen.messages, []);
    assert.deepEqual(screen.refreshes, [true]);
    assert.deepEqual(screen.navigation, ['back']);
  }
});

test('상신된 확정 상세·신청 화면은 ON_TIME 없는 목록에서도 저장된 시간으로 열린다', async () => {
  for (const name of ['ROV010301', 'ROV010202']) for (const status of ['S', 'A', 'W']) for (const requested of [0, 2]) {
    const saved = { ...confirmationRow, CONFIRM_JOB_NO: 'QRC00002', CONFIRM_APPROVAL_NO: 'AP-CONFIRM', AP_STATUS: status,
      WORK_CODE: 'N2', RC_HOUR: requested, RC_WEEK_HOUR: requested, RC_MONTH_HOUR: requested + 3,
      CONFIRM_NDS_DATE: '20261205', CONFIRM_NDS_TIME: '0800', CONFIRM_NDE_DATE: '20261205', CONFIRM_NDE_TIME: '1947' };
    const api = setup((service, method) => {
      if (['calTime', 'weekTime', 'getOnTime'].includes(method)) throw new Error('Unexpected recalculation of saved confirmation');
      if (method === 'get' && service === 'PORU010337SVC') return { TYPE: 1, PORU010337G1: [saved] };
      return detailResponses(service, method);
    });
    const screen = api.screen(name, { source: { plan: planRow, confirmation: saved, viewer: applicant }, kind: 'confirmed' });
    const state = await screen.act('mount');
    assert.equal(state.loading, false);
    if (name === 'ROV010301') assert.equal(state.ready, true);
    const hours = name === 'ROV010301' ? state.dt.hours : state.accumulatedHours;
    assert.deepEqual(hours, { requested, weekTotal: requested, monthTotal: requested + 3, week: 0, month: 3 });
    assert.equal(state.dt.confirmationId, saved.CONFIRM_JOB_NO);
    assert.equal(screen.messages.length, 0);
    assert.ok(!api.calls.some(call => ['calTime', 'weekTime', 'getOnTime'].includes(call.method)));
  }
});

test('저장된 확정의 시간 편집 때만 ON_TIME을 한 번 준비하고 재사용한다', async () => {
  const saved = { ...confirmationRow, CONFIRM_JOB_NO: 'QRC00002', AP_STATUS: 'W', WORK_CODE: 'N2',
    RC_HOUR: 2, RC_WEEK_HOUR: 2, RC_MONTH_HOUR: 5 };
  const api = setup((service, method, body) => {
    if (service === 'PORU010337SVC' && method === 'get') return { TYPE: 1, PORU010337G1: [saved] };
    if (method === 'getOnTime') return { TYPE: 1, PORU010337F1: [{ ON_TIME: '0800', WORK_CODE: 'N2' }] };
    if (method === 'calTime') {
      assert.equal(body.PORU010337F1.ON_TIME, '0800');
      assert.equal(body.PORU010337F1.WORK_CODE, 'N2');
      return { TYPE: 1, PORU010337F1: [{ OVER_TIME: 3 }] };
    }
    return detailResponses(service, method);
  });
  const screen = api.screen('ROV010202', { source: { plan: planRow, confirmation: saved, viewer: applicant } });
  await screen.act('mount');
  api.calls.length = 0;
  await screen.act('setIsChange', true);
  await screen.act('changeTo', new Date(2026, 11, 5, 19));
  assert.deepEqual(api.calls.map(call => call.method), ['getOnTime', 'calTime']);
  api.calls.length = 0;
  const state = await screen.act('changeTo', new Date(2026, 11, 5, 20));
  assert.deepEqual(api.calls.map(call => call.method), ['calTime']);
  assert.equal(state.accumulatedHours.requested, 3);
  assert.equal(screen.messages.length, 0);
});

test('현재 OVT처럼 표시 설정과 다른 신청자 상세 여부에 따라 누적시간을 표시한다', async () => {
  for (const flag of ['Y', 'N', undefined]) {
    for (const name of ['ROV010101', 'ROV010201', 'ROV010202', 'ROV010301']) {
      const api = setup(detailResponses, 'KO', { OT_TOT_TIME_DISP_YN: flag });
      const screen = api.screen(name, { source: name === 'ROV010201' ? undefined : { plan: planRow, confirmation: confirmationRow, viewer: applicant }, kind: 'planned' });
      const state = await screen.act('mount');
      assert.equal(state.showStats, flag === 'Y', name + ':' + flag);
      if (name === 'ROV010101') assert.equal(textContent(screen.view()).includes('총 보상'), flag === 'Y');
      else assert.equal(formMetadata(screen.view()).filter(row => ['주누적', '월누적'].includes(row.title)).length, flag === 'Y' ? 2 : 0);
    }
    const requester = { ...planRow, EMP_ID: 'REQUESTER' };
    const api = setup((service, method) => service === 'PORU010336SVC' && method === 'get'
      ? { TYPE: 1, PORU010336G1: [requester] } : detailResponses(service, method), 'KO', { OT_TOT_TIME_DISP_YN: flag });
    const screen = api.screen('ROV010301', { source: { plan: requester, viewer: applicant }, kind: 'planned' });
    const state = await screen.act('mount');
    assert.equal(state.showStats, true);
    assert.equal(formMetadata(screen.view()).filter(row => ['주누적', '월누적'].includes(row.title)).length, 2);
  }
});

test('예정의 조출포함은 신규 기본값·편집 저장값을 표시하고 선택한 Y/N만 저장한다', async () => {
  for (const edit of [false, true]) {
    const plan = { ...planRow, AP_STATUS: 'W', XX_CHECK: 'Y' };
    const api = setup((service, method) => service === 'PORU010336SVC' && method === 'get'
      ? { TYPE: 1, PORU010336G1: [plan] } : detailResponses(service, method));
    const screen = api.screen('ROV010201', edit ? { source: { plan, viewer: applicant } } : {});
    await screen.act('mount');
    assert.equal(elements(screen.view(), 'LVCheckBox')[0].props.value, edit);
    await screen.act('setOvertimeInfo', { ...screen.render().overtimeInfo, reason: 'Support' });
    await screen.act('setApprovalLine', [{ AP_EMP_ID: 'EMP2' }]);
    for (const checked of [!edit, edit]) {
      api.calls.length = 0;
      elements(screen.view(), 'LVCheckBox')[0].props.onChange(checked);
      assert.equal(elements(screen.view(), 'LVCheckBox')[0].props.value, checked);
      assert.equal(api.calls.length, 0);
      await screen.act('handleSubmit');
      assert.deepEqual(api.calls.map(call => call.method), ['saveApproval']);
      assert.equal(api.calls[0].body.PORU010336F23.XX_CHECK, checked ? 'Y' : 'N');
    }
  }
});

test('보상 예정 비고는 신규·편집 입력과 저장, 상세 읽기 전용 표시까지 연결된다', async () => {
  for (const edit of [false, true]) {
    const plan = { ...planRow, AP_STATUS: 'W', XX_CHECK: 'Y', REMARKS: 'Original notes' };
    const api = setup((service, method) => service === 'PORU010336SVC' && method === 'get'
      ? { TYPE: 1, PORU010336G1: [plan] } : detailResponses(service, method));
    const screen = api.screen('ROV010201', edit ? { source: { plan, viewer: applicant } } : {});
    await screen.act('mount');
    const notes = elements(screen.view(), 'LVFormOfContents').find(row => row.props.title === '비고');
    const input = elements(notes, 'Input')[0];
    assert.equal(input.props.value, edit ? 'Original notes' : '');
    await screen.act('setOvertimeInfo', { ...screen.render().overtimeInfo, reason: 'Support' });
    await screen.act('setApprovalLine', [{ AP_EMP_ID: 'EMP2' }]);
    api.calls.length = 0;
    input.props.onChangeText(' Updated notes ');
    assert.equal(screen.render().overtimeInfo.remarks, ' Updated notes ');
    assert.deepEqual(api.calls, []);
    await screen.act('handleSubmit');
    assert.deepEqual(api.calls.map(call => call.method), ['saveApproval']);
    assert.equal(api.calls[0].body.PORU010336F23.REMARKS, ' Updated notes ');
  }
  for (const status of ['W', 'S', 'R', 'A']) for (const early of ['Y', 'N']) {
    const plan = { ...planRow, AP_STATUS: status, XX_CHECK: early, REMARKS: 'Review notes' };
    const api = setup((service, method) => service === 'PORU010336SVC' && method === 'get'
      ? { TYPE: 1, PORU010336G1: [plan] } : detailResponses(service, method));
    const screen = api.screen('ROV010301', { source: { plan, viewer: applicant }, kind: 'planned' });
    await screen.act('mount');
    assert.equal(formMetadata(screen.view()).find(row => row.title === '비고').text, 'Review notes');
    assert.equal(elements(screen.view(), 'Input').length, 0);
    const checkbox = elements(screen.view(), 'LVCheckBox');
    assert.equal(checkbox.length, 1);
    assert.equal(checkbox[0].props.label, '조출포함');
    assert.equal(checkbox[0].props.value, early === 'Y');
    assert.equal(checkbox[0].props.disabled, true);
    assert.equal(checkbox[0].props.onChange, undefined);
    assert.ok(!api.calls.some(call => call.service === 'PORU010337SVC'));
  }
});

test('보상 확정 신청·상세는 평일/휴일을 번역 표시하고 숨김 내부 필드를 편집 항목으로 추가하지 않는다', async () => {
  for (const language of ['KO', 'EN']) for (const [rawFlag, planFlag, expectedKO, expectedEN] of [
    ['Y', 'N', '휴일', 'Holiday'], ['N', 'Y', '평일', 'Weekday'],
    [undefined, 'Y', '휴일', 'Holiday'], [undefined, undefined, '-', '-'],
  ]) {
    const plan = { ...planRow, HOLI_GUBUN: planFlag, XX_CHECK: 'Y', REMARKS: 'Plan notes' };
    const row = { ...confirmationRow, CONFIRM_JOB_NO: 'RC-1', AP_STATUS: 'S', HOLI_GUBUN: rawFlag, XX_CHECK: 'Y', RC_HOUR: 8, RC_WEEK_HOUR: 20, RC_MONTH_HOUR: 30 };
    const api = setup((service, method) => method === 'get' && service !== 'PORU010399SVC'
      ? { TYPE: 1, [service.replace(/SVC$/, '') + 'G1']: service === 'PORU010336SVC' ? [plan] : [row] } : detailResponses(service, method), language);
    for (const name of ['ROV010202', 'ROV010301']) {
      const screen = api.screen(name, { source: { plan, confirmation: row, viewer: applicant }, kind: 'confirmed' });
      await screen.act('mount');
      const day = formMetadata(screen.view()).find(form => form.title === (language === 'KO' ? '평일/휴일' : 'Weekday/Holiday'));
      assert.ok(day, name);
      assert.equal(day.text, language === 'KO' ? expectedKO : expectedEN);
      assert.equal(day.inputs.length, 0);
      assert.ok(!elements(screen.view(), 'LVCheckBox').some(node => node.props.label === (language === 'KO' ? '조출포함' : 'Include early work')));
      if (name === 'ROV010202') {
        api.calls.length = 0;
        await screen.act('handleSubmit');
        assert.deepEqual(api.calls.map(call => call.method), ['saveApproval']);
        assert.equal(api.calls[0].body.PORU010337F23.XX_CHECK, 'Y');
        assert.equal(api.calls[0].body.PORU010337F23.HOLI_GUBUN, rawFlag ?? planFlag);
      }
    }
  }
});

test('예정 저장·재상신·결재는 웹의 XX_CHECK·REMARKS·HOLI_GUBUN 값을 그대로 전송한다', async () => {
  for (const [early, holiday, notes] of [['Y', 'N', '  Notes\nsecond line  '], ['N', 'Y', '']]) {
    const plan = { ...planRow, AP_STATUS: 'W', XX_CHECK: early, HOLI_GUBUN: holiday, REMARKS: notes };
    const respond = (service, method) => service === 'PORU010336SVC' && method === 'get'
      ? { TYPE: 1, PORU010336G1: [plan] } : detailResponses(service, method);
    const expected = { XX_CHECK: early, REMARKS: notes, HOLI_GUBUN: holiday };
    const fields = row => ({ XX_CHECK: row.XX_CHECK, REMARKS: row.REMARKS, HOLI_GUBUN: row.HOLI_GUBUN });
    for (const edit of [false, true]) {
      const api = setup(respond);
      const screen = api.screen('ROV010201', edit ? { source: { plan, viewer: applicant } } : {});
      await screen.act('mount');
      await screen.act('setOvertimeInfo', { ...screen.render().overtimeInfo, includeEarly: early === 'Y', holiday: holiday === 'Y', remarks: notes, reason: 'Support' });
      await screen.act('setApprovalLine', [{ AP_EMP_ID: 'EMP2' }]);
      api.calls.length = 0;
      await screen.act('handleSubmit');
      assert.deepEqual(api.calls.map(call => call.method), ['saveApproval']);
      assert.deepEqual(fields(api.calls[0].body.PORU010336F23), expected);
      assert.deepEqual(Object.keys(api.calls[0].body), ['PORU010336F23', 'PORU010336G33']);
    }
    const api = setup(respond);
    const screen = api.screen('ROV010301', { source: { plan, viewer: applicant }, kind: 'planned' });
    await screen.act('mount');
    for (const [handler, method] of [['handleReApprove', 'saveApproval'], ['handleApproveForApprover', 'GApproval'], ['handleRecallForApprover', 'GCollect'], ['handleRefusalForApprover', 'GApprovalCancel']]) {
      await screen.act('setRefusalReason', 'Reason');
      api.calls.length = 0;
      await screen.act(handler);
      assert.deepEqual(api.calls.map(call => call.method), [method]);
      const sent = method === 'saveApproval' ? api.calls[0].body.PORU010336F23 : api.calls[0].body.PORU010336G1.data[0];
      assert.deepEqual(fields(sent), expected);
      if (method !== 'saveApproval') assert.deepEqual(Object.keys(api.calls[0].body), ['PORU010336G1']);
    }
    assert.deepEqual(fields(plan), expected);
  }
});

test('확정 저장·재상신·결재는 조회된 보상 필드를 보존하고 누락된 경우에만 예정값을 사용한다', async () => {
  const cases = [
    { raw: { XX_CHECK: 'Y', HOLI_GUBUN: 'N', REMARKS: '  Confirmed notes\nline  ' }, expected: { XX_CHECK: 'Y', HOLI_GUBUN: 'N', REMARKS: '  Confirmed notes\nline  ' } },
    { raw: { XX_CHECK: 'N', HOLI_GUBUN: 'Y', REMARKS: '' }, expected: { XX_CHECK: 'N', HOLI_GUBUN: 'Y', REMARKS: '' } },
    { raw: {}, expected: { XX_CHECK: 'Y', HOLI_GUBUN: 'N', REMARKS: '  Plan notes  ' } },
    { raw: { XX_CHECK: null, HOLI_GUBUN: null, REMARKS: null }, expected: { XX_CHECK: 'Y', HOLI_GUBUN: 'N', REMARKS: '  Plan notes  ' } },
    { raw: { XX_CHECK: '', HOLI_GUBUN: '', REMARKS: '' }, expected: { XX_CHECK: '', HOLI_GUBUN: '', REMARKS: '' } },
  ];
  const fields = row => ({ XX_CHECK: row.XX_CHECK, HOLI_GUBUN: row.HOLI_GUBUN, REMARKS: row.REMARKS });
  for (const item of cases) {
    const plan = { ...planRow, XX_CHECK: 'Y', HOLI_GUBUN: 'N', REMARKS: '  Plan notes  ' };
    const saved = { ...confirmationRow, CONFIRM_JOB_NO: 'RC-1', AP_STATUS: 'W', RC_HOUR: 8, RC_WEEK_HOUR: 20, RC_MONTH_HOUR: 30,
      CONFIRM_NDS_DATE: '20261205', CONFIRM_NDS_TIME: '0844', CONFIRM_NDE_DATE: '20261205', CONFIRM_NDE_TIME: '1707' };
    for (const key of ['XX_CHECK', 'HOLI_GUBUN', 'REMARKS']) delete saved[key];
    Object.assign(saved, item.raw);
    const original = { ...saved };
    const api = setup((service, method) => method === 'get' && service !== 'PORU010399SVC'
      ? { TYPE: 1, [service.replace(/SVC$/, '') + 'G1']: service === 'PORU010336SVC' ? [plan] : [saved] } : detailResponses(service, method));
    for (const name of ['ROV010202', 'ROV010301']) {
      const screen = api.screen(name, { source: { plan, confirmation: saved, viewer: applicant }, kind: 'confirmed' });
      const state = await screen.act('mount');
      assert.deepEqual(fields(state.dt.source.confirmation), item.expected);
      const actions = name === 'ROV010202' ? [['handleSubmit', 'saveApproval']]
        : [['handleReApprove', 'saveApproval'], ['handleApproveForApprover', 'GApproval'], ['handleRecallForApprover', 'GCollect'], ['handleRefusalForApprover', 'GApprovalCancel']];
      for (const [handler, method] of actions) {
        if (name === 'ROV010301') await screen.act('setRefusalReason', 'Reason');
        api.calls.length = 0;
        await screen.act(handler);
        assert.deepEqual(api.calls.map(call => call.method), [method]);
        const sent = method === 'saveApproval' ? api.calls[0].body.PORU010337F23 : api.calls[0].body.PORU010337G1.data[0];
        assert.deepEqual(fields(sent), item.expected);
        if (method !== 'saveApproval') assert.deepEqual(Object.keys(api.calls[0].body), ['PORU010337G1']);
      }
    }
    assert.deepEqual(saved, original);
  }
});

test('예정 신규·수정 저장은 웹 폼의 날짜·인사정보·문서번호·결재선 전체를 보존한다', async () => {
  const approvalLine = [
    { LINE_NO: 1, AP_TYPE: 'AP', AP_EMP_ID: 'EMP2', AP_EMP_NAME: 'Approver', AP_DEPT_CODE: 'D2', AP_DEPT_NAME: 'Review', SMS_FLAG: 'Y', TP_SEQ: '10' },
    { LINE_NO: 2, AP_TYPE: 'SP', AP_EMP_ID: 'EMP3', AP_EMP_NAME: 'Reference', AP_DEPT_CODE: 'D3', AP_DEPT_NAME: 'Reference', SMS_FLAG: 'N', TP_SEQ: '20' },
  ];
  for (const edit of [false, true]) {
    const api = setup(detailResponses);
    const screen = api.screen('ROV010201');
    const source = { COMPANY_CODE: 'TEST', EMP_ID: 'EMP1', DEPT_CODE: 'D1', POSITION_CODE: 'P1', OT_LEVEL: '2', EMAIL: 'test@example.test', WORK_CODE: 'HD',
      ...(edit ? { JOB_NO: 'RW-KEEP', APPROVAL_NO: 'QL-KEEP', AP_STATUS: 'W', H_ND_DATE: '20261231', APPROVAL_CHECK: 'Y', CONFIRM_JOB_NO: null } : {}) };
    await screen.act('setOvertimeInfo', { ...screen.render().overtimeInfo, applicant, source, workDate: new Date(2026, 11, 31),
      start: new Date(2026, 11, 31, 23, 30), end: new Date(2027, 0, 1, 0, 0),
      reason: '  Work reason\nsecond line  ', remarks: ' Notes ', includeEarly: true, holiday: true });
    await screen.act('setApprovalLine', approvalLine);
    api.calls.length = 0;
    await screen.act('handleSubmit');
    assert.deepEqual(api.calls.map(call => call.method), ['saveApproval']);
    assert.deepEqual(api.calls[0].body, {
      PORU010336F23: { ...source, S_COMPANY_CODE: 'TEST', SS_COMPANY_CODE: 'TEST', SS_EMP_ID: 'EMP1', SS_USER_ROLE: 'U',
        EMP_NAME: 'Tester', DEPT_NAME: 'Development', POSITION_NAME: 'Staff', ND_TYPE: 'T', ND_DATE: '20261231', START_TIME: '2330',
        CLOSING_DATE: '20270101', CLOSING_TIME: '0000', XX_CHECK: 'Y', HOLI_GUBUN: 'Y', DUTY_GUBUN: 'N', MORN_GUBUN: 'N', HOME_GUBUN: 'N',
        REASON: '  Work reason\nsecond line  ', REMARKS: ' Notes ' },
      PORU010336G33: { data: approvalLine },
    });
  }
});

test('확정 신규·수정·재상신은 원 예정·확정 식별자와 계산된 시간·결재선·변경사유를 전송한다', async () => {
  const approvalLine = [{ LINE_NO: 1, AP_TYPE: 'AP', AP_EMP_ID: 'EMP2', AP_EMP_NAME: 'Approver', AP_DEPT_CODE: 'D2', AP_DEPT_NAME: 'Review', SMS_FLAG: 'Y' }];
  for (const saved of [false, true]) for (const hasParentId of [false, true]) {
    const plan = { ...planRow, JOB_NO: 'RW-PARENT', APPROVAL_NO: 'QL-PLAN', DEPT_CODE: 'D1', POSITION_CODE: 'P1', EMAIL: 'test@example.test', OT_LEVEL: '2', WORK_CODE: 'N2', REASON: '  Work reason  ' };
    const raw = { ...confirmationRow, JOB_NO: 'RW-PARENT', APPROVAL_NO: 'QL-PLAN', DEPT_CODE: 'D1', POSITION_CODE: 'P1', EMAIL: plan.EMAIL, OT_LEVEL: '2', WORK_CODE: 'N2',
      ND_TYPE: 'T', H_ND_DATE: '20261205', RC_WEEK: '49', RC_MONTH: '202612', APPROVAL_CHECK: 'Y', AP_STATUS: 'W', CONFIRM_REMARKS: '  Confirm notes  ', REASON: plan.REASON,
      CHANGE_CHECK: 'Y', RC_CHANGE_REASON: '  Changed time\nreason  ',
      ...(hasParentId ? { H_JOB_NO: 'RW-PARENT' } : {}),
      ...(saved ? { CONFIRM_JOB_NO: 'RC-KEEP', CONFIRM_APPROVAL_NO: 'QL-CONFIRM', CONFIRM_NDS_DATE: '20261205', CONFIRM_NDS_TIME: '0844', CONFIRM_NDE_DATE: '20261205', CONFIRM_NDE_TIME: '1707', RC_HOUR: 8, RC_WEEK_HOUR: 20.5, RC_MONTH_HOUR: 38 } : {}),
    };
    const api = setup((service, method) => {
      if (method === 'get' && service !== 'PORU010399SVC') return { TYPE: 1, [service.replace(/SVC$/, '') + 'G1']: service === 'PORU010336SVC' ? [plan] : [raw] };
      if (method === 'getApproval33') return { TYPE: 1, [service.replace(/SVC$/, '') + 'G33']: approvalLine };
      return detailResponses(service, method);
    });
    for (const name of saved ? ['ROV010202', 'ROV010301'] : ['ROV010202']) {
      api.calls.length = 0;
      const screen = api.screen(name, { source: { plan, confirmation: raw, viewer: applicant }, kind: 'confirmed' });
      await screen.act('mount');
      if (saved) assert.ok(!api.calls.some(call => ['getOnTime', 'calTime', 'weekTime'].includes(call.method)));
      api.calls.length = 0;
      await screen.act(name === 'ROV010202' ? 'handleSubmit' : 'handleReApprove');
      assert.deepEqual(api.calls.map(call => call.method), ['saveApproval']);
      const sent = api.calls[0].body.PORU010337F23;
      for (const key of ['JOB_NO', 'APPROVAL_NO', 'H_ND_DATE', 'RC_WEEK', 'RC_MONTH', 'EMP_ID', 'DEPT_CODE', 'POSITION_CODE', 'EMAIL', 'OT_LEVEL', 'APPROVAL_CHECK', 'CONFIRM_REMARKS', 'REASON', 'WA_START_DATE', 'WA_START_TIME', 'WA_END_DATE', 'WA_END_TIME']) assert.deepEqual(sent[key], raw[key], key);
      assert.equal(sent.H_JOB_NO, 'RW-PARENT');
      assert.equal(sent.CONFIRM_JOB_NO, saved ? 'RC-KEEP' : undefined);
      assert.equal(sent.CONFIRM_APPROVAL_NO, saved ? 'QL-CONFIRM' : undefined);
      assert.equal(sent.ND_TYPE, 'T');
      assert.equal(sent.ND_DATE, '20261205');
      assert.equal(sent.START_TIME, '0844');
      assert.equal(sent.CLOSING_DATE, '20261205');
      assert.equal(sent.CLOSING_TIME, '1707');
      assert.equal(sent.ND_DATE_P, '20261205');
      assert.equal(sent.START_TIME_P, '0830');
      assert.equal(sent.CLOSING_DATE_P, '20261205');
      assert.equal(sent.CLOSING_TIME_P, '1700');
      assert.equal(sent.CHANGE_CHECK, 'Y');
      assert.equal(sent.RC_CHANGE_REASON, '  Changed time\nreason  ');
      assert.equal(sent.APPLY_HOUR_W, 8);
      assert.equal(sent.APPLY_HOUR_M, 8);
      assert.equal(sent.APPLY_WEEK_HOUR, 20.5);
      assert.equal(sent.APPLY_MONTH_HOUR, 38);
      assert.deepEqual(api.calls[0].body.PORU010337G33.data, approvalLine);
    }
  }
});

test('결재·결재자 회수·반려는 웹처럼 조회 행의 모든 문서·신청자·시간·사유 필드를 G1.data로 보존한다', async () => {
  const plan = { ...planRow, JOB_NO: 'RW-KEEP', APPROVAL_NO: 'QL-PLAN', H_ND_DATE: planRow.ND_DATE, DEPT_CODE: 'D1', POSITION_CODE: 'P1', OT_LEVEL: '2',
    REASON: '  Work reason  ', AP_STATUS: 'S', NEXT_ID: 'EMP1', LAST_ID: 'EMP2', XX_CHECK: 'N', REMARKS: '', EMAIL: 'test@example.test', APPROVAL_CHECK: 'Y', AP_LIM_DATE: '20261231' };
  const raw = { ...confirmationRow, ...plan, CONFIRM_JOB_NO: 'RC-KEEP', CONFIRM_APPROVAL_NO: 'QL-CONFIRM', H_JOB_NO: plan.JOB_NO, CONFIRM_NDS_DATE: '20261205', CONFIRM_NDS_TIME: '0844', CONFIRM_NDE_DATE: '20261205', CONFIRM_NDE_TIME: '1707',
    RC_HOUR: 8, RC_WEEK_HOUR: 20.5, RC_MONTH_HOUR: 38, RC_WEEK: '49', RC_MONTH: '202612', CHANGE_CHECK: 'Y', RC_CHANGE_REASON: '  Change reason  ', CONFIRM_REMARKS: ' Confirm notes ' };
  for (const kind of ['planned', 'confirmed']) {
    const api = setup((service, method) => method === 'get' && service !== 'PORU010399SVC'
      ? { TYPE: 1, [service.replace(/SVC$/, '') + 'G1']: service === 'PORU010336SVC' ? [plan] : [raw] } : detailResponses(service, method));
    const screen = api.screen('ROV010301', { source: { plan, confirmation: raw, viewer: applicant }, kind });
    await screen.act('mount');
    const service = kind === 'planned' ? 'PORU010336' : 'PORU010337';
    for (const [handler, method] of [['handleApproveForApprover', 'GApproval'], ['handleRecallForApprover', 'GCollect'], ['handleRefusalForApprover', 'GApprovalCancel']]) {
      await screen.act('setRefusalReason', '  Reject reason\nsecond line  ');
      api.calls.length = 0;
      await screen.act(handler);
      assert.deepEqual(api.calls.map(call => call.method), [method]);
      assert.deepEqual(api.calls[0].body, { [service + 'G1']: { data: [{
        ...(kind === 'planned' ? plan : raw), ND_TYPE: 'T', S_COMPANY_CODE: 'TEST', SS_COMPANY_CODE: 'TEST', SS_EMP_ID: 'EMP1', SS_USER_ROLE: 'U',
        ...(method === 'GApprovalCancel' ? { CANCEL_REMARKS: '  Reject reason\nsecond line  ' } : {}),
      }] } });
    }
  }
});
