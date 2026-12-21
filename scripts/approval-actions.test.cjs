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
function renderScreen(screen, employeeId, detail, overtimeFlag) {
  let stateIndex = 0;
  const store = {
    empInfo: { EMP_ID: employeeId, OT_TOT_TIME_DISP_YN: overtimeFlag },
    setLeaveRefresh() {},
  };
  const react = {
    ...React,
    useState(initial) {
      return [stateIndex++ === 3 ? detail : initial, () => {}];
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
    '@/src/i18n': { trMsg: (_, fallback) => fallback, useLanguageVersion() {}, getLanguage: () => 'KO' },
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
  };
  const Screen = loadModule(`src/screens/${screen}.tsx`, imports).default;
  const buttons = [];
  const formTitles = [];
  function visit(node) {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== 'object') return;
    if (node.type === 'LVButton') buttons.push(node.props.title);
    if (node.type === 'LVFormOfContents') formTitles.push(node.props.title);
    visit(node.props?.children);
  }
  visit(Screen({ navigation: {} }));
  return { buttons, formTitles };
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
