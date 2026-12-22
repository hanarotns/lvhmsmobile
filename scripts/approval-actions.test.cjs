/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');

function loadModule(relativePath, imports = {}) {
  const fileName = path.join(__dirname, '..', relativePath);
  const source = fs.readFileSync(fileName, 'utf8');
  const compiled = ts.transpileModule(source, {
    fileName,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      esModuleInterop: true,
    },
    reportDiagnostics: true,
  });
  assert.equal(compiled.diagnostics.length, 0);
  const module = { exports: {} };
  new Function('require', 'module', 'exports', compiled.outputText)(id => {
    assert.ok(id in imports, `Unexpected import: ${id}`);
    return imports[id];
  }, module, module.exports);
  return module.exports;
}

const approval = loadModule('src/screens/Common/approval.ts');
const line = (id, type, status, employee) => ({
  LINE_ID: String(id), AP_TYPE: type, LINE_STATUS: status, APPROVAL_EMP_ID: employee,
});
const lines = [
  line(10, 'AP', 'C', 'later'),
  line(0, 'SP', 'A', 'submitter'),
  line(2, 'AP', 'A', 'last'),
  line(1, 'AP', 'A', 'earlier'),
  line(3, 'AP', 'C', 'next'),
];

test('결재선 숫자 순서로 판정하고 SP와 차기 결재자는 결재자 회수에서 제외한다', () => {
  const original = [...lines];
  assert.deepEqual(approval.getApproverActions(lines, 'next'), {
    isNextApprover: true, canRecallForApprover: false,
  });
  assert.equal(approval.getApproverActions(lines, 'last').canRecallForApprover, true);
  for (const employee of ['later', 'earlier', 'submitter', 'unrelated']) {
    assert.deepEqual(approval.getApproverActions(lines, employee), {
      isNextApprover: false, canRecallForApprover: false,
    });
  }
  const repeated = [line(1, 'AP', 'A', 'same'), line(2, 'AP', 'C', 'same')];
  assert.deepEqual(approval.getApproverActions(repeated, 'same'), {
    isNextApprover: true, canRecallForApprover: false,
  });
  assert.deepEqual(approval.getApproverActions(undefined, undefined), {
    isNextApprover: false, canRecallForApprover: false,
  });
  assert.deepEqual(lines, original);
});

// 실제 상세 화면을 렌더링하되 네이티브 UI, 저장소와 API를 대체한다.
function renderScreen(screen, employeeId, detail, overtimeFlag, deductionSummary) {
  let stateIndex = 0;
  const store = {
    empInfo: { EMP_ID: employeeId, OT_TOT_TIME_DISP_YN: overtimeFlag },
    setLeaveRefresh() {},
  };
  const react = {
    ...React,
    useState(initial) {
      const index = stateIndex++;
      return [index === 3 ? detail : index === 8 && screen === 'AnnualLeave/LEA010301' ? deductionSummary : initial, () => {}];
    },
    useEffect() {},
    useLayoutEffect() {},
  };
  const useStore = selector => selector(store);
  const imports = {
    react,
    'react-native': { StyleSheet: { create: value => value }, View: 'View', TouchableOpacity: 'TouchableOpacity', Alert: {} },
    '@/src/components': new Proxy({}, { get: (_, name) => name === 'LVStyles' ? {} : name }),
    '@/src/lib': { Util: {
      isEmpty: value => value == null || value === '' || (typeof value === 'object' && Object.keys(value).length === 0),
      convertDateTime: () => '',
    } },
    '@/src/i18n': { trMsg: (_, fallback, params) => fallback.replace(/\{(\w+)\}/g, (match, key) => params?.[key] ?? match), useLanguageVersion() {}, getLanguage: () => 'KO' },
    '@/src/stores/empStore': { useEmpStore: useStore },
    '@/src/stores/loginStore': { useLoginStore: useStore },
    '@/src/stores/refreshStore': { useRefreshStore: useStore },
    '@/src/stores/sessionStore': { useSessionStore: useStore },
    '@react-navigation/native': { useNavigation: () => ({}), useRoute: () => ({ params: {} }) },
    '@ui-kitten/components': { Input: 'Input' },
    dayjs: require('dayjs'),
    'dayjs/locale/ko': {},
    '../Common/Action': {},
    '../Common/approval': approval,
    './Action': {},
    './leaveDeduction': loadModule('src/screens/AnnualLeave/leaveDeduction.ts'),
  };
  const Screen = loadModule(`src/screens/${screen}.tsx`, imports).default;
  const buttons = [];
  const formTitles = [];
  const texts = [], chips = [];
  function visit(node) {
    if (Array.isArray(node)) return node.forEach(visit);
    if (typeof node === 'string' || typeof node === 'number') { texts.push(String(node)); return; }
    if (!node || typeof node !== 'object') return;
    if (node.type === 'LVButton') buttons.push(node.props.title);
    if (node.type === 'LVFormOfContents') formTitles.push(node.props.title);
    if (node.type === 'LVChip') chips.push(node.props);
    visit(node.props?.children);
  }
  visit(Screen({ navigation: {} }));
  return { buttons, formTitles, texts, chips };
}

for (const [type, screen] of [
  ['ND', 'Overtime/OVT010301'],
  ['NC', 'Overtime/OVT010301'],
  ['VA', 'AnnualLeave/LEA010301'],
  ['VS', 'AnnualLeave/LEA020301'],
  ['CT', 'Etc/ETC010403'],
]) {
  test(`${type}: 차기 결재자·마지막 결재자 버튼과 상신자 기존 동작을 구분한다`, () => {
    const detail = {
      EMP_ID: 'submitter', AP_STATUS: 'S', DETAIL: [],
      APPR_LINE: lines, APPR_LINE_DISP: lines,
      // 이전 서버 필드가 달라도 현재 결재선을 기준으로 판단한다.
      LAST_ID: 'unrelated', NEXT_ID: 'unrelated',
      ...(type === 'NC' ? { CONFIRM_JOB_NO: 'NC001', CONFIRM_P_STATUS: 'S' } : {}),
    };
    const buttons = (employee, overrides) => renderScreen(screen, employee, { ...detail, ...overrides }).buttons;
    assert.deepEqual(buttons('next'), ['반려', '결재']);
    assert.deepEqual(buttons('last'), ['회수']);
    for (const employee of ['earlier', 'later', 'unrelated']) {
      assert.deepEqual(buttons(employee), []);
    }
    assert.deepEqual(buttons('submitter'), ['회수']);
    assert.deepEqual(buttons('submitter', { AP_STATUS: 'W', CONFIRM_P_STATUS: 'W' }), ['삭제', '상신']);
    assert.deepEqual(buttons('next', { AP_STATUS: 'A', CONFIRM_P_STATUS: 'A' }), []);
    const sample = [line(1, 'AP', 'C', 'next'), line(0, 'SP', 'A', 'sp-only')];
    assert.deepEqual(buttons('next', { APPR_LINE: sample, APPR_LINE_DISP: sample }), ['반려', '결재']);
    assert.deepEqual(buttons('sp-only', { APPR_LINE: sample, APPR_LINE_DISP: sample }), []);
  });
}

test('시간외 상세: 상신자와 로그인 사원이 다르면 결재선·표시 설정과 무관하게 주·월 누적을 확인한다', () => {
  const detail = { EMP_ID: 'submitter', AP_STATUS: 'S', APPR_LINE_DISP: lines };
  const totals = (employee, flag, overrides) =>
    renderScreen('Overtime/OVT010301', employee, { ...detail, ...overrides }, flag)
      .formTitles.filter(title => ['주누적', '월누적'].includes(title));

  for (const flag of ['N', undefined]) {
    for (const employee of ['next', 'last', 'earlier', 'later', 'unrelated']) {
      assert.deepEqual(totals(employee, flag), ['주누적', '월누적']);
      assert.deepEqual(totals(employee, flag, { AP_STATUS: 'A' }), ['주누적', '월누적']);
    }
    for (const employee of ['submitter', undefined]) {
      assert.deepEqual(totals(employee, flag), []);
    }
    assert.deepEqual(totals('submitter', flag, {
      APPR_LINE_DISP: [line(1, 'AP', 'C', 'submitter')],
    }), []);
    for (const type of ['SP', 'RF']) {
      assert.deepEqual(totals('viewer', flag, {
        APPR_LINE_DISP: [line(1, type, 'C', 'viewer')],
      }), ['주누적', '월누적']);
    }
    assert.deepEqual(totals('next', flag, { APPR_LINE_DISP: undefined }), ['주누적', '월누적']);
    assert.deepEqual(totals('unrelated', flag, { APPR_LINE_DISP: [] }), ['주누적', '월누적']);
    assert.deepEqual(totals('next', flag, { EMP_ID: undefined }), []);
  }
  assert.deepEqual(totals('submitter', 'Y'), ['주누적', '월누적']);
  assert.deepEqual(totals('unrelated', 'Y'), ['주누적', '월누적']);
});

test('휴가 상세의 총 일수 자리에 보상·연차를 표시하고 기존 칩과 변경정보는 유지한다', () => {
  const item = { VA_TYPE: 'VM', VA_DATE: '20261210', PERIOD: 0.5, DAY_02: 0.5, HQNAME_03: '오전반차' };
  const detail = { AP_STATUS: 'S', PERIOD: 0.5, DETAIL: [item] };
  const summary = { rewardDays: 0.5, annualDays: 0, mixedDays: 0, unknownDays: 0, otherDays: 0 };
  const render = (data, result) => renderScreen('AnnualLeave/LEA010301', 'APPROVER', data, undefined, result);
  const pending = render(detail, summary);
  assert.ok(pending.texts.includes('예상 보상휴가 0.5일 / 연차 0일'));
  const notice = '※ 결재완료 시점의 잔여 보상휴가에 따라 변경될 수 있습니다.';
  assert.ok(pending.texts.includes(notice));
  assert.ok(!pending.texts.includes('총 0.5 일'));
  assert.ok(pending.chips.some(chip => chip.rightText === '오전반차 (0.5)'));
  const complete = render({ ...detail, AP_STATUS: 'A' }, { ...summary, mixedDays: 0.5, unknownDays: 1, otherDays: 2 });
  assert.ok(!complete.texts.includes(notice));
  for (const text of ['보상휴가 0.5일 / 연차 0일', '보상휴가·연차 혼합 0.5일', '차감 구분 미확인 1일', '기타 휴가 2일']) {
    assert.ok(complete.texts.includes(text));
  }
  const failed = render(detail);
  assert.ok(!failed.texts.includes(notice));
  assert.ok(failed.texts.includes('총 0.5 일'));
  assert.ok(failed.texts.includes('차감 구분을 확인할 수 없습니다.'));
  const other = render({ ...detail, DETAIL: [{ VA_TYPE: 'OD', PERIOD: 1 }] });
  assert.ok(!other.texts.includes(notice));
  assert.ok(!other.texts.includes('차감 구분을 확인할 수 없습니다.'));
  const change = render({ ...detail, CGRQ_JOB_NO: 'CHANGE', RQ_TYPE: 'VU' });
  assert.ok(!change.texts.includes(notice));
  assert.ok(change.formTitles.includes('변경정보'));
  assert.ok(change.texts.includes('총 0.5 일'));
  assert.ok(!change.texts.includes('차감 구분을 확인할 수 없습니다.'));
});

test('휴가 상세는 미완료 입사년도 문서만 신청자 잔액을 조회하고 재조회 시 현재 값으로 다시 계산한다', async () => {
  const file = path.resolve(__dirname, '../src/screens/AnnualLeave/LEA010301.tsx');
  const parsed = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  assert.equal(parsed.parseDiagnostics.length, 0);
  const main = parsed.statements.filter(ts.isVariableStatement).flatMap(s => [...s.declarationList.declarations]).find(d => d.name.getText(parsed) === 'LEA010301');
  const mount = main.initializer.body.statements.filter(ts.isVariableStatement).flatMap(s => [...s.declarationList.declarations]).find(d => d.name.getText(parsed) === 'mount');
  const code = ts.transpileModule('return ' + mount.initializer.getText(parsed) + ';', { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const { getLeaveDeductionSummary } = loadModule('src/screens/AnnualLeave/leaveDeduction.ts');
  for (const [status, mode, type, change, vaType, reads] of [
    ['S', 'E', 'VA', undefined, 'VM', 1], ['W', 'E', 'VA', undefined, 'VM', 1],
    ['R', 'E', 'VA', undefined, 'VM', 1], ['C', 'E', 'VA', undefined, 'VM', 1],
    ['A', 'E', 'VA', undefined, 'VM', 0], ['S', 'A', 'VA', undefined, 'VM', 0],
    ['S', 'E', 'VU', 'CHANGE', 'VM', 0], ['S', 'E', 'VA', undefined, 'OD', 0],
  ]) {
    const state = {}, calls = [];
    let hours = 4;
    const res = { COMPANY_CODE: 'CLIENT', EMP_ID: 'REQUESTER', ANNUAL_YEAR_GUBUN: mode, CGRQ_JOB_NO: change };
    const Action = loadModule('src/screens/AnnualLeave/Action.tsx', {
      '@/src/i18n': { trMsg: (_, fallback) => fallback }, 'react-native': { Alert: {} },
      '@/src/lib': { Util: { toastMsg() { throw new Error('Unexpected toast'); } }, Fetch: { request: async (service, method, options) => {
        calls.push({ service, method, body: JSON.parse(options.body) });
        if (service === 'PTHR_DGMD_REWARDSVC') return [{ ISSUE_S_DATE: '20260101', ISSUE_E_DATE: '20261231', REMAIN_TIME: hours }];
        if (method === 'getDetailM') return { TYPE: 1, PORU010302F1: res };
        if (method === 'getDetail35') return { TYPE: 1, PORU010302G35: [{ VA_TYPE: vaType, VA_DATE: '20261210', PERIOD: 0.5, USE_GUBUN: 'R' }] };
        if (method === 'getApproval33') return { TYPE: 1, PORU010302G33: [] };
        throw new Error(`Unexpected request: ${service}/${method}`);
      } } },
    });
    const env = {
      route: { params: { COMPANY_CODE: 'CLIENT', RQ_EMP_ID: 'REQUESTER', JOB_NO: 'VA-1', AP_STATUS: status, RQ_TYPE: type } },
      empInfo: { COMPANY_CODE: 'APPROVER-COMPANY', EMP_ID: 'APPROVER' }, Action, getLeaveDeductionSummary,
      customVaType: {}, COMAction: { getApprLine: async () => [] }, Fetch: {},
      setLoading: value => { state.loading = value; }, setDeductionSummary: value => { state.summary = value; },
      setDt: value => { state.dt = value; }, setFileList() {},
    };
    const run = new Function(...Object.keys(env), code)(...Object.values(env));
    await run();
    let balances = calls.filter(call => call.service === 'PTHR_DGMD_REWARDSVC');
    assert.equal(balances.length, reads);
    if (reads) {
      assert.deepEqual(balances[0].body, {
        COMPANY_CODE: 'CLIENT', EMP_ID: 'REQUESTER',
        COLUMN_KEY: ['COMPANY_CODE', 'EMP_ID', 'ISSUE_S_DATE', 'ISSUE_E_DATE', 'REMAIN_TIME'],
        WHERE_KEY: ['COMPANY_CODE', 'EMP_ID'],
      });
      assert.equal(state.summary.rewardDays, 0.5);
      hours = 0;
      await run();
      balances = calls.filter(call => call.service === 'PTHR_DGMD_REWARDSVC');
      assert.equal(balances.length, 2);
      assert.equal(state.summary.rewardDays, 0);
      assert.equal(state.summary.annualDays, 0.5);
    } else if (status === 'A') assert.equal(state.summary.rewardDays, 0.5);
    else if (mode === 'A') assert.equal(state.summary.annualDays, 0.5);
    else assert.equal(state.summary, undefined);
    assert.equal(state.dt.deductionSummary, undefined);
    assert.equal(state.loading, false);
  }
});

test('보상 잔액 조회는 기본 전체 컬럼 대신 필요한 컬럼만 요청하고 오류를 빈 잔액으로 반환하지 않는다', async () => {
  const rows = [{ ISSUE_S_DATE: '20260101', ISSUE_E_DATE: '20261231', REMAIN_TIME: 4 }];
  for (const response of [rows, [], undefined, { TYPE: -1, MSG: '조회 실패' }]) {
    const calls = [], messages = [];
    const Action = loadModule('src/screens/AnnualLeave/Action.tsx', {
      '@/src/i18n': { trMsg: (_, fallback) => fallback }, 'react-native': { Alert: {} },
      '@/src/lib': {
        Util: { toastMsg: (message, type) => messages.push({ message, type }) },
        Fetch: { request: async (service, method, options) => {
          calls.push({ service, method, body: JSON.parse(options.body) });
          return response;
        } },
      },
    });
    const applicant = Object.freeze({ COMPANY_CODE: 'CLIENT', EMP_ID: 'REQUESTER' });
    const result = await Action.getRewardBalance(applicant);
    assert.deepEqual(result, Array.isArray(response) ? response : undefined);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].service, 'PTHR_DGMD_REWARDSVC');
    assert.equal(calls[0].method, 'get');
    assert.deepEqual(calls[0].body.COLUMN_KEY, ['COMPANY_CODE', 'EMP_ID', 'ISSUE_S_DATE', 'ISSUE_E_DATE', 'REMAIN_TIME']);
    assert.deepEqual(calls[0].body.WHERE_KEY, ['COMPANY_CODE', 'EMP_ID']);
    assert.deepEqual(messages, response?.TYPE === -1 ? [{ message: '조회 실패', type: 'error' }] : []);
  }
});
