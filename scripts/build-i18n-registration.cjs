/* global __dirname */
const fs = require('node:fs');
const path = require('node:path');
const { Buffer } = require('node:buffer');
const { splitMessagePair } = require('./split-i18n-message.cjs');
const root = path.resolve(__dirname, '..');
const input = JSON.parse(fs.readFileSync(path.join(root, 'i18n/new-messages.json'), 'utf8'));
const mapping = JSON.parse(fs.readFileSync(path.join(root, 'i18n/message-mapping.json'), 'utf8'));
const existingIds = new Set(mapping.entries.flatMap(item => item.candidates));
const columns = ['MSG_ID', 'MSG_LANG', 'L_FUNC_CODE', 'MSG_TYPE', 'KEYWORD', 'MSG_CONTENTS', 'MSG_TOOLTIP', 'REMARKS', 'STATUS', 'TIME_ZONE', 'ADD_DATE', 'ADD_USER_ID', 'ADD_USER_NAME', 'CHANGE_DATE', 'CHANGE_USER_ID', 'CHANGE_USER_NAME'];
const timestampExpression = "CAST(SYSTIMESTAMP AT TIME ZONE '+09:00' AS TIMESTAMP)";
const placeholders = text => [...text.matchAll(/\{(value\d+)\}/g)].map(item => item[1]).sort().join(',');
const ids = new Set();
const sourceIds = new Set(input.messages.map(message => message.MSG_ID));
if (sourceIds.size !== input.messages.length) throw new Error('Duplicate source MSG_ID');
const messageParts = {};
const rows = [];
for (const message of input.messages) {
  if (!/^MOBILE_(?!000000)[0-9]{6}$/.test(message.MSG_ID)) throw new Error(`Invalid mobile MSG_ID: ${message.MSG_ID}`);
  if (existingIds.has(message.MSG_ID)) throw new Error(`Conflicting MSG_ID: ${message.MSG_ID}`);
  if (!message.KO?.trim() || !message.EN?.trim()) throw new Error(`Missing KO/EN: ${message.MSG_ID}`);
  if (placeholders(message.KO) !== placeholders(message.EN)) throw new Error(`Placeholder mismatch: ${message.MSG_ID}`);
  const chunks = splitMessagePair(message);
  const partIds = chunks.KO.map((_, index) => index === 0 ? message.MSG_ID : `${message.MSG_ID}_P${String(index + 1).padStart(2, '0')}`);
  if (partIds.length > 1) messageParts[message.MSG_ID] = partIds;
  partIds.forEach((id, index) => {
    if (ids.has(id) || existingIds.has(id) || (id !== message.MSG_ID && sourceIds.has(id))) throw new Error(`Conflicting part MSG_ID: ${id}`);
    ids.add(id);
    for (const language of ['KO', 'EN']) rows.push({
      MSG_ID: id,
      MSG_LANG: language,
      L_FUNC_CODE: input.defaults.L_FUNC_CODE,
      MSG_TYPE: input.defaults.MSG_TYPE,
      KEYWORD: input.defaults.KEYWORD,
      MSG_CONTENTS: chunks[language][index],
      MSG_TOOLTIP: input.defaults.MSG_TOOLTIP,
      REMARKS: input.defaults.REMARKS,
      STATUS: input.defaults.STATUS,
      TIME_ZONE: input.defaults.TIME_ZONE,
      ADD_DATE: input.defaults.ADD_DATE,
      ADD_USER_ID: input.defaults.ADD_USER_ID,
      ADD_USER_NAME: input.defaults.ADD_USER_NAME,
      CHANGE_DATE: input.defaults.CHANGE_DATE,
      CHANGE_USER_ID: input.defaults.CHANGE_USER_ID,
      CHANGE_USER_NAME: input.defaults.CHANGE_USER_NAME,
    });
  });
}
const tableOption = process.argv.indexOf('--table');
const table = tableOption === -1 ? 'G1EADM.ADMSY011' : process.argv[tableOption + 1];
if (tableOption !== -1 && (!table || !/^[A-Za-z_][A-Za-z0-9_$#]*(?:\.[A-Za-z_][A-Za-z0-9_$#]*)?$/.test(table))) throw new Error('Supply a valid table or schema.table name.');
const result = {
  table,
  description: 'DB 등록 전 검토 자료입니다. 영문은 초안이며 실제 DB에는 실행하지 않았습니다.',
  columns,
  sourceMessageCount: input.messages.length,
  splitMessageCount: Object.keys(messageParts).length,
  messageCount: ids.size,
  rowCount: rows.length,
  rows,
};
const lengths = rows.map(row => ({
  MSG_ID: row.MSG_ID,
  MSG_LANG: row.MSG_LANG,
  characterCount: Array.from(row.MSG_CONTENTS).length,
  utf8ByteCount: Buffer.byteLength(row.MSG_CONTENTS, 'utf8'),
  MSG_CONTENTS: row.MSG_CONTENTS,
}));
const lengthReport = {
  column: 'MSG_CONTENTS',
  limit: 200,
  charUsed: 'B',
  databaseCharacterSet: 'AL32UTF8',
  note: 'VARCHAR2(200 BYTE), AL32UTF8 확인 완료. 초과 문구는 분할 등록하며 각 부분을 순서대로 연결하면 원문과 완전히 동일합니다.',
  splitMessages: Object.entries(messageParts).map(([MSG_ID, parts]) => ({ MSG_ID, parts })),
  originalUtf8ByteOverflow: input.messages.flatMap(message => ['KO', 'EN'].map(language => ({
    MSG_ID: message.MSG_ID,
    MSG_LANG: language,
    utf8ByteCount: Buffer.byteLength(message[language], 'utf8'),
    MSG_CONTENTS: message[language],
  }))).filter(row => row.utf8ByteCount > 200),
  characterOverflow: lengths.filter(row => row.characterCount > 200),
  utf8ByteOverflow: lengths.filter(row => row.utf8ByteCount > 200),
};
if (lengthReport.utf8ByteOverflow.length) throw new Error('A split message still exceeds 200 bytes');
const signInFolder = path.join(root, 'src/screens/SignIn');
const signInFiles = fs.readdirSync(signInFolder)
  .filter(file => file.endsWith('.tsx'))
  .map(file => path.join(signInFolder, file));
signInFiles.push(
  path.join(root, 'src/navigation/RootNavigator.tsx'),
  path.join(root, 'src/navigation/SignInNavigator.tsx'),
);
const signInIds = new Set();
for (const file of signInFiles) {
  const source = fs.readFileSync(file, 'utf8');
  for (const [, id] of source.matchAll(/\btrMsg\(\s*['"]([^'"]+)['"]/g)) {
    if (!sourceIds.has(id)) throw new Error(`Missing sign-in message: ${id}`);
    for (const partId of messageParts[id] ?? [id]) signInIds.add(partId);
  }
}
const signInMessages = { KO: {}, EN: {} };
for (const row of rows) {
  if (signInIds.has(row.MSG_ID)) signInMessages[row.MSG_LANG][row.MSG_ID] = row.MSG_CONTENTS;
}
fs.writeFileSync(path.join(root, 'i18n/message-length-report.json'), JSON.stringify(lengthReport, null, 2) + '\n');
fs.writeFileSync(path.join(root, 'i18n/db-registration.json'), JSON.stringify(result, null, 2) + '\n');
fs.writeFileSync(path.join(root, 'src/i18n/messageParts.ts'), '// 등록 자료 생성 스크립트가 생성합니다. 전체 문구를 조회할 때 순서대로 연결합니다.\nexport const messageParts: Record<string, readonly string[]> = ' + JSON.stringify(messageParts, null, 2) + ';\n');
fs.writeFileSync(path.join(root, 'src/i18n/signInMessages.ts'), '// 등록 자료 생성 스크립트가 생성하는 로그인 전용 문구입니다.\nexport const signInMessages = ' + JSON.stringify(signInMessages, null, 2) + ';\n');
if (table) {
  const quote = value => {
    if (value === null) return 'NULL';
    if (typeof value === 'object' && value?.sql === timestampExpression) return timestampExpression;
    if (typeof value !== 'string') throw new Error('Unsupported Oracle registration value');
    const codes = { '\n': 10, '\r': 13, '&': 38 };
    return value.split(/([\r\n&])/).filter(part => part !== '').map(part =>
      Object.hasOwn(codes, part) ? `CHR(${codes[part]})` : `'${part.replace(/'/g, "''")}'`
    ).join(' || ') || "''";
  };
  const statements = rows.map(row => `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(key => quote(row[key])).join(', ')});`);
  const header = [
    '-- MSG_CONTENTS: VARCHAR2(200 BYTE) / DB 문자셋: AL32UTF8 / 모든 등록 문구 200바이트 이하',
    `-- 원문 ${input.messages.length}개 중 ${Object.keys(messageParts).length}개를 분할했습니다. 부분 ID를 순서대로 연결하면 원문과 같습니다.`,
    '-- 분할 정의: src/i18n/messageParts.ts / 길이 검사: message-length-report.json',
    '-- DBeaver용 Oracle KO/EN 신규 메시지 등록 초안. 영문 검토 후 실행하세요.',
    `-- 대상: ${table} / 신규 메시지 ${ids.size}개 / KO·EN ${rows.length}행`,
    '-- 모바일 전용 6자리 순번 ID 등록용입니다. 등록 전 확인 SQL로 대상 ID의 기존 행을 조회하세요.',
    '-- COMMIT은 포함하지 않습니다. 등록 결과 확인 후 직접 COMMIT 또는 ROLLBACK 하세요.',
    '-- ADD_DATE: 실행 시점의 GMT +09:00 시각 / 미지정 컬럼: NULL',
    '-- 실행 설정: Manual commit / Commit type = No commit / Error handling = Stop + rollback',
    '-- 전체 파일을 SQL 스크립트 실행(Execute SQL Script)으로 실행하세요.',
    '-- SQL*Plus SET 명령은 제외했습니다. 줄바꿈과 &는 CHR()로 보존합니다.',
    '-- 등록 전후 확인: db-registration-check.sql / 상세 안내: DBEAVER.md',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(root, 'i18n/db-registration.sql'), header + statements.join('\n') + '\n');
  const targetIds = [...ids].map(id => '  ' + quote(id)).join(',\n');
  const check = [
    '-- 읽기 전용 확인 SQL: INSERT 실행 전후 같은 연결·세션에서 실행하세요.',
    '-- 최초 등록 전: 결과 0행. 결과가 있으면 이미 등록된 대상이 있으므로 전체 INSERT를 재실행하지 마세요.',
    `-- 등록 후: KO·EN 각각 ROW_COUNT=${ids.size}, MESSAGE_COUNT=${ids.size}가 기대값입니다.`,
    '-- 커밋 전 결과는 같은 세션에서만 확인할 수 있습니다.',
    'SELECT MSG_LANG, COUNT(*) AS ROW_COUNT, COUNT(DISTINCT MSG_ID) AS MESSAGE_COUNT',
    `FROM ${table}`,
    "WHERE MSG_LANG IN ('KO', 'EN')",
    '  AND MSG_ID IN (',
    targetIds,
    ')',
    'GROUP BY MSG_LANG',
    'ORDER BY MSG_LANG;',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(root, 'i18n/db-registration-check.sql'), check);
}
console.log(`Prepared ${ids.size} messages / ${rows.length} KO/EN rows. No database commands were executed.`);
