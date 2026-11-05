/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const project = path.resolve(__dirname, '..');
const signInFiles = [
  'src/navigation/RootNavigator.tsx',
  'src/navigation/SignInNavigator.tsx',
  'src/screens/SignIn/index.tsx',
  'src/screens/SignIn/SGN010101.tsx',
  'src/screens/SignIn/SGN010201.tsx',
  'src/screens/SignIn/SGN030101.tsx',
];

// 네이티브·네트워크를 실행하지 않고 실제 TS 스토어와 초기화 로직을 검증합니다.
function setup() {
  const cache = new Map();
  function load(file) {
    let resolved = path.resolve(project, file);
    if (!path.extname(resolved)) {
      resolved = fs.existsSync(resolved + '.ts') ? resolved + '.ts' : path.join(resolved, 'index.ts');
    }
    if (cache.has(resolved)) return cache.get(resolved).exports;
    const module = { exports: {} };
    cache.set(resolved, module);
    const compiled = ts.transpileModule(fs.readFileSync(resolved, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    }).outputText;
    const localRequire = name => {
      if (name.startsWith('@/')) return load(name.slice(2));
      if (name.startsWith('.')) return load(path.resolve(path.dirname(resolved), name));
      return require(name);
    };
    new Function('require', 'module', 'exports', compiled)(localRequire, module, module.exports);
    return module.exports;
  }
  return { load };
}

function portal(language = 'KO', user = 'alice', rows) {
  return {
    session: { USER_ID: user, COMPANY_CODE: 'TEST', USER_LANG: language },
    message: rows ?? [{ MSG_ID: 'F_SAVE', MSG_CONTENTS: language === 'EN' ? 'Save' : '저장' }],
    hMenu: [{ CODE: 'SETTINGS', NAME: language === 'EN' ? 'Settings' : '설정' }],
  };
}

test('메시지 맵은 잘못된 행·빈 문구를 제외하고 안전하게 키를 조회한다', () => {
  const { load } = setup();
  const { createMessageMap, translate, parseLanguage } = load('src/i18n/core');
  const map = createMessageMap([
    { MSG_ID: 'F_SAVE', MSG_CONTENTS: 'Save' },
    { MSG_ID: 'F_SAVE', MSG_CONTENTS: '' },
    { MSG_ID: 'COUNT', MSG_CONTENTS: 'Total: {value1}' },
    { MSG_ID: 1, MSG_CONTENTS: 'invalid' }, null,
  ]);
  assert.equal(translate(map, 'F_SAVE', '저장'), 'Save');
  assert.equal(translate(map, 'COUNT', '', { value1: 0 }), 'Total: 0');
  assert.equal(translate(map, 'COUNT', '', { value1: '$&' }), 'Total: $&');
  assert.equal(translate(map, 'COUNT'), 'Total: {value1}');
  assert.equal(translate(map, 'constructor', '기본값'), '기본값');
  assert.equal(translate(map, 'UNKNOWN', '원문 유지'), '원문 유지');
  assert.equal(parseLanguage('EN'), 'EN');
  assert.equal(parseLanguage('FR'), null);
});

test('로그인 초기화는 세션·메뉴·현재 언어 메시지를 반영하고 이전 언어 키를 제거한다', () => {
  const { load } = setup();
  const { applyPortalInitialization } = load('src/i18n/portalSession');
  const { trMsg } = load('src/i18n');
  const { useLanguageStore } = load('src/stores/languageStore');
  const { useSessionStore } = load('src/stores/sessionStore');
  const { useMenuStore } = load('src/stores/menuStore');
  assert.equal(applyPortalInitialization(portal('KO', 'alice', [{ MSG_ID: 'OLD', MSG_CONTENTS: '이전 문구' }])), true);
  assert.equal(applyPortalInitialization(portal('EN')), true);
  assert.equal(trMsg('F_SAVE', '저장'), 'Save');
  assert.equal(trMsg('OLD', '대체 문구'), '대체 문구');
  assert.equal(useSessionStore.getState().sessionInfo.USER_LANG, 'EN');
  assert.equal(useMenuStore.getState().menuInfo[0].NAME, 'Settings');
  const before = useLanguageStore.getState();
  assert.equal(applyPortalInitialization({ ...portal('KO'), message: null }), false);
  assert.equal(applyPortalInitialization({ ...portal('KO'), session: { USER_ID: 'alice', USER_LANG: 'FR' } }), false);
  assert.equal(useLanguageStore.getState(), before);
});

test('분할된 모든 KO/EN 문구는 기존 ID로 조회하면 원문과 완전히 동일하다', () => {
  const { load } = setup();
  const { applyPortalInitialization } = load('src/i18n/portalSession');
  const { trMsg } = load('src/i18n');
  const registration = JSON.parse(fs.readFileSync(path.join(project, 'i18n/db-registration.json')));
  const originals = JSON.parse(fs.readFileSync(path.join(project, 'i18n/new-messages.json'))).messages;
  for (const language of ['KO', 'EN']) {
    applyPortalInitialization(portal(language, 'alice', registration.rows.filter(row => row.MSG_LANG === language)));
    for (const original of originals) assert.equal(trMsg(original.MSG_ID, '기본 문구'), original[language], `${original.MSG_ID}: ${language}`);
  }
});

test('분할 문구는 누락 시 전체 기본값을 표시하고 완성된 문구에서 변수를 치환한다', () => {
  const { load } = setup();
  const { createMessageMap, translate } = load('src/i18n/core');
  const { messageParts } = load('src/i18n/messageParts');
  const [id, parts] = Object.entries(messageParts)[0];
  const rows = parts.map((partId, index) => ({ MSG_ID: partId, MSG_CONTENTS: index === 0 ? 'Hello {name}' : '!' }));
  assert.equal(translate(createMessageMap(rows), id, '기본 문구', { name: 'Sam' }), 'Hello Sam' + '!'.repeat(parts.length - 1));
  for (let index = 0; index < rows.length; index++) {
    assert.equal(translate(createMessageMap(rows.filter((_, current) => current !== index)), id, '기본 문구'), '기본 문구');
  }
});

test('분할은 유니코드·치환 변수·공백·줄바꿈을 보존하고 각 부분을 200바이트 이내로 만든다', () => {
  const { splitMessagePair } = require('./split-i18n-message.cjs');
  const original = { KO: '가'.repeat(67) + ' {value1}\n원문 유지', EN: 'A'.repeat(199) + '😀{value1}\n & text' };
  const parts = splitMessagePair(original);
  assert.equal(parts.KO.length, parts.EN.length);
  for (const language of ['KO', 'EN']) {
    assert.equal(parts[language].join(''), original[language]);
    assert.ok(parts[language].every(part => new TextEncoder().encode(part).length <= 200));
    assert.equal(parts[language].filter(part => part.includes('{value1}')).length, 1);
  }
});

test('로그아웃 시 현재 언어 메시지를 비운다', () => {
  const { load } = setup();
  const { applyPortalInitialization } = load('src/i18n/portalSession');
  const { useSessionStore } = load('src/stores/sessionStore');
  const { useLanguageStore } = load('src/stores/languageStore');
  applyPortalInitialization(portal('EN'));
  useSessionStore.getState().setSessionInfo(null);
  assert.equal(Object.keys(useLanguageStore.getState().messages).length, 0);
  assert.equal(useLanguageStore.getState().language, 'KO');
});

test('로그인 전에 불러온 폼 설정도 계정의 최신 메시지를 표시하고 입력 키를 유지한다', () => {
  const { load } = setup();
  const { applyPortalInitialization } = load('src/i18n/portalSession');
  const fields = load('src/screens/Etc/data/personnelFields.ts');
  const registration = JSON.parse(fs.readFileSync(path.join(project, 'i18n/db-registration.json')));
  const catalog = JSON.parse(fs.readFileSync(path.join(project, 'i18n/new-messages.json'))).messages;
  const originalKeys = Object.values(fields).flatMap(group => group.map(field => field.key));
  for (const language of ['KO', 'EN', 'KO']) {
    applyPortalInitialization(portal(language, 'alice', registration.rows.filter(row => row.MSG_LANG === language)));
    for (const group of Object.values(fields)) {
      for (const field of group) {
        const descriptor = Object.getOwnPropertyDescriptor(field, 'label');
        assert.equal(typeof descriptor.get, 'function');
        const id = descriptor.get.toString().match(/MOBILE_\d{6}/)[0];
        assert.equal(field.label, catalog.find(message => message.MSG_ID === id)[language]);
      }
    }
    assert.deepEqual(Object.values(fields).flatMap(group => group.map(field => field.key)), originalKeys);
    assert.equal(fields.familyFields[0].key, 'F_NAME');
  }
});

test('언어 저장은 전역 날짜 로케일을 바꾸지 않는다', () => {
  const { load } = setup();
  const dayjs = require('dayjs');
  const { useLanguageStore } = load('src/stores/languageStore');
  const before = dayjs.locale();
  useLanguageStore.getState().replace('EN', []);
  assert.equal(dayjs.locale(), before);
  useLanguageStore.getState().reset();
  assert.equal(dayjs.locale(), before);
});

test('전체 화면과 공통 컴포넌트는 등록된 모바일 ID로 표시 문구를 조회한다', () => {
  function files(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
      const file = path.join(dir, entry.name);
      return entry.isDirectory() ? files(file) : [file];
    });
  }
  const catalog = new Map(JSON.parse(fs.readFileSync(path.join(project, 'i18n/new-messages.json'))).messages.map(row => [row.MSG_ID, row]));
  for (const file of files(path.join(project, 'src'))) {
    const relative = path.relative(project, file);
    if (!/\.[jt]sx?$/.test(file) || relative.startsWith('src/i18n/') || relative.endsWith('/termContent.tsx')) continue;
    const source = fs.readFileSync(file, 'utf8');
    const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith('.js') ? ts.ScriptKind.JSX : ts.ScriptKind.TSX);
    function visit(node) {
      if (ts.isCallExpression(node) && node.expression.getText(parsed) === 'trMsg') {
        const id = node.arguments[0];
        assert.ok(ts.isStringLiteral(id) && catalog.has(id.text), `${relative}: 미등록 메시지 ID`);
        let parent = node.parent;
        while (parent && !ts.isFunctionLike(parent)) parent = parent.parent;
        assert.ok(parent, `${relative}: 로그인 전 모듈 로딩 시점에 번역을 고정하면 안 됩니다`);
      }
      const korean = /[가-힣]/.test(node.text ?? '');
      if (korean && (ts.isJsxText(node) || (ts.isStringLiteral(node) && ts.isJsxAttribute(node.parent)))) {
        assert.fail(`${relative}: 다국어 조회가 없는 JSX 문구 ${node.text.trim()}`);
      }
      ts.forEachChild(node, visit);
    }
    visit(parsed);
    assert.doesNotMatch(source, /\btranslateLabel\s*\(/);
  }
});

test('모바일 전용 순번 ID가 등록 목록과 화면 조회에 일치한다', () => {
  const report = JSON.parse(fs.readFileSync(path.join(project, 'i18n/message-mapping.json')));
  const proposed = JSON.parse(fs.readFileSync(path.join(project, 'i18n/new-messages.json'))).messages;
  const existing = new Set(report.entries.flatMap(entry => entry.candidates));
  const catalog = new Map(proposed.map(row => [row.MSG_ID, row]));
  assert.equal(catalog.size, proposed.length);
  assert.equal(report.entries.length, catalog.size);
  assert.ok(proposed.every(row => /^MOBILE_(?!000000)[0-9]{6}$/.test(row.MSG_ID) && !existing.has(row.MSG_ID) && row.KO && row.EN));
  for (const entry of report.entries) {
    assert.equal(entry.existing, false);
    assert.equal(catalog.get(entry.MSG_ID)?.KO, entry.source);
  }
  for (const info of report.migration.files) {
    for (const site of info.sites) assert.ok(catalog.has(site.MSG_ID), `${info.file}: ${site.MSG_ID}`);
    const text = fs.readFileSync(path.join(project, info.file), 'utf8');
    for (const match of text.matchAll(/\btrMsg\(\s*['"]([^'"]+)['"]/g)) assert.ok(catalog.has(match[1]), `${info.file}: ${match[1]}`);
  }
});

test('로그인 전에 사용하는 KO/EN 문구가 등록 목록과 일치한다', () => {
  const { load } = setup();
  const { translate } = load('src/i18n/core');
  const { signInMessages } = load('src/i18n/signInMessages');
  const catalog = new Map(JSON.parse(fs.readFileSync(path.join(project, 'i18n/new-messages.json'))).messages.map(row => [row.MSG_ID, row]));
  for (const file of signInFiles) {
    const source = fs.readFileSync(path.join(project, file), 'utf8');
    for (const [, id] of source.matchAll(/\btrMsg\(\s*['"]([^'"]+)['"]/g)) {
      assert.ok(catalog.has(id), id);
      for (const language of ['KO', 'EN']) {
        assert.equal(translate(signInMessages[language], id), catalog.get(id)[language], id);
      }
    }
  }
});

test('신규 DB 등록 자료는 각 메시지를 KO/EN 두 행으로 만들고 지정된 컬럼값을 유지한다', () => {
  const registration = JSON.parse(fs.readFileSync(path.join(project, 'i18n/db-registration.json')));
  const proposed = JSON.parse(fs.readFileSync(path.join(project, 'i18n/new-messages.json'))).messages;
  const keys = new Set();
  const { load } = setup();
  const { messageParts } = load('src/i18n/messageParts');
  const expectedIds = proposed.flatMap(message => messageParts[message.MSG_ID] ?? [message.MSG_ID]);
  assert.equal(new Set(expectedIds).size, expectedIds.length);
  assert.equal(registration.sourceMessageCount, proposed.length);
  assert.equal(registration.messageCount, expectedIds.length);
  assert.equal(registration.rows.length, expectedIds.length * 2);
  assert.equal(registration.table, 'G1EADM.ADMSY011');
  for (const row of registration.rows) {
    const key = `${row.MSG_ID}:${row.MSG_LANG}`;
    assert.equal(keys.has(key), false);
    keys.add(key);
    assert.equal(row.L_FUNC_CODE, 'POR');
    assert.equal(row.MSG_TYPE, 'L');
    assert.equal(row.KEYWORD, '모바일사용');
    for (const column of ['MSG_TOOLTIP', 'REMARKS', 'CHANGE_DATE', 'CHANGE_USER_ID', 'CHANGE_USER_NAME']) assert.equal(row[column], null);
    assert.equal(row.STATUS, 'C');
    assert.equal(row.TIME_ZONE, 'GMT +09:00');
    assert.equal(row.ADD_USER_ID, 'shpark93');
    assert.equal(row.ADD_USER_NAME, '박소희');
    assert.deepEqual(row.ADD_DATE, { sql: "CAST(SYSTIMESTAMP AT TIME ZONE '+09:00' AS TIMESTAMP)" });
    assert.ok(row.MSG_CONTENTS.trim());
    assert.ok(new TextEncoder().encode(row.MSG_CONTENTS).length <= 200, `${row.MSG_ID}: exceeds 200 bytes`);
    assert.ok(['KO', 'EN'].includes(row.MSG_LANG));
  }
  for (const message of proposed) {
    const placeholders = text => [...text.matchAll(/\{(value\d+)\}/g)].map(x => x[1]).sort();
    assert.deepEqual(placeholders(message.KO), placeholders(message.EN));
  }
  const sql = fs.readFileSync(path.join(project, 'i18n/db-registration.sql'), 'utf8');
  assert.doesNotMatch(sql, /^\s*(?:SET|COMMIT|ROLLBACK)\b/im);
  assert.equal(sql.split('\n').filter(line => /^INSERT INTO /.test(line)).length, registration.rows.length);
  // 실제 SQL의 문자열을 읽어 줄바꿈·작은따옴표·변수가 등록 JSON과 동일한지 확인합니다.
  const stringPart = "(?:'(?:[^']|'')*'|CHR\\((?:10|13|38)\\))";
  const valuePattern = "(?:CAST\\(SYSTIMESTAMP AT TIME ZONE '\\+09:00' AS TIMESTAMP\\)|NULL|" + stringPart + '(?:\\s*\\|\\|\\s*' + stringPart + ')*)';
  const statementPattern = new RegExp('INSERT INTO G1EADM\\.ADMSY011 \\(([^)]+)\\) VALUES \\((' + valuePattern + '(?:,\\s*' + valuePattern + ')*)\\);', 'g');
  const statements = [...sql.matchAll(statementPattern)];
  assert.equal(statements.length, registration.rows.length);
  statements.forEach((statement, index) => {
    assert.deepEqual(statement[1].split(', '), registration.columns);
    const values = [...statement[2].matchAll(new RegExp(valuePattern, 'g'))].map(([value]) => {
      if (value === 'NULL') return null;
      if (value.startsWith('CAST(')) return { sql: value };
      return [...value.matchAll(new RegExp(stringPart, 'g'))].map(([part]) =>
        part.startsWith('CHR(') ? String.fromCharCode(Number(part.slice(4, -1))) : part.slice(1, -1).replace(/''/g, "'")
      ).join('');
    });
    assert.deepEqual(values, registration.columns.map(column => registration.rows[index][column]));
  });
  const check = fs.readFileSync(path.join(project, 'i18n/db-registration-check.sql'), 'utf8');
  assert.doesNotMatch(check, /^\s*(?:INSERT|UPDATE|DELETE|MERGE|COMMIT|ROLLBACK)\b/im);
  const checkedIds = [...check.matchAll(/^  '([^']+)'[,]?$/gm)].map(match => match[1]);
  assert.deepEqual(checkedIds.sort(), expectedIds.sort());
  const lengthReport = JSON.parse(fs.readFileSync(path.join(project, 'i18n/message-length-report.json')));
  const lengths = registration.rows.map(row => ({
    MSG_ID: row.MSG_ID,
    MSG_LANG: row.MSG_LANG,
    characterCount: Array.from(row.MSG_CONTENTS).length,
    utf8ByteCount: new TextEncoder().encode(row.MSG_CONTENTS).length,
    MSG_CONTENTS: row.MSG_CONTENTS,
  }));
  assert.equal(lengthReport.limit, 200);
  assert.equal(lengthReport.charUsed, 'B');
  assert.equal(lengthReport.databaseCharacterSet, 'AL32UTF8');
  assert.deepEqual(lengthReport.characterOverflow, lengths.filter(row => row.characterCount > 200));
  assert.deepEqual(lengthReport.utf8ByteOverflow, lengths.filter(row => row.utf8ByteCount > 200));
  assert.equal(lengthReport.utf8ByteOverflow.length, 0);
  assert.doesNotMatch(sql, /^-- 실행 보류:/);
});
