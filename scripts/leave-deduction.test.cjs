/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.resolve(__dirname, '../src/screens/AnnualLeave/leaveDeduction.ts'), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const loaded = { exports: {} };
new Function('exports', compiled)(loaded.exports);
const { calculateLeaveDeduction, getLeaveDeductionSummary } = loaded.exports;
const reward = '보상휴가 : 1.0일 (9.25h)';
const day = { VA_TYPE: 'VY', PERIOD: 1 };
const morning = { VA_TYPE: 'VM', PERIOD: 0.5 };
const afternoon = { VA_TYPE: 'VA', PERIOD: '0.5' };

test('종일 상세 두 행은 보상 8시간과 연차 1일을 차감한다', () => {
  assert.deepEqual(calculateLeaveDeduction(reward, [day, day]), {
    initialRewardHours: 9.25, rewardDeductionHours: 8,
    remainingRewardHours: 1.25, annualDeductionDays: 1,
  });
});

test('2일짜리 단일 상세는 보상잔액을 유지하고 연차 2일을 차감한다', () => {
  assert.deepEqual(calculateLeaveDeduction(reward, [{ ...day, PERIOD: 2 }]), {
    initialRewardHours: 9.25, rewardDeductionHours: 0,
    remainingRewardHours: 9.25, annualDeductionDays: 2,
  });
});

test('잔액 부족으로 연차 처리한 후에도 다음 상세의 보상 사용을 판단한다', () => {
  assert.deepEqual(calculateLeaveDeduction(reward, [{ ...day, PERIOD: 2 }, morning]), {
    initialRewardHours: 9.25, rewardDeductionHours: 4,
    remainingRewardHours: 5.25, annualDeductionDays: 2,
  });
});

test('상세 순서에 따라 보상과 연차 차감을 순차 계산한다', () => {
  assert.deepEqual(calculateLeaveDeduction(reward, [day, morning]), {
    initialRewardHours: 9.25, rewardDeductionHours: 8,
    remainingRewardHours: 1.25, annualDeductionDays: 0.5,
  });
  assert.deepEqual(calculateLeaveDeduction(reward, [morning, day]), {
    initialRewardHours: 9.25, rewardDeductionHours: 4,
    remainingRewardHours: 5.25, annualDeductionDays: 1,
  });
});

test('오전·오후 반차를 각각 4시간씩 차감하고 부족한 반차는 연차로 처리한다', () => {
  assert.deepEqual(calculateLeaveDeduction(reward, [morning, afternoon, morning]), {
    initialRewardHours: 9.25, rewardDeductionHours: 8,
    remainingRewardHours: 1.25, annualDeductionDays: 0.5,
  });
});

test('표시 일수 대신 시간값을 기준으로 판단하며 정확히 일치하는 잔액도 사용한다', () => {
  assert.deepEqual(calculateLeaveDeduction('보상휴가 : 0.0일 (4h)', [morning]), {
    initialRewardHours: 4, rewardDeductionHours: 4,
    remainingRewardHours: 0, annualDeductionDays: 0,
  });
  assert.deepEqual(calculateLeaveDeduction('보상휴가 : 1.0일 (3.99h)', [morning]), {
    initialRewardHours: 3.99, rewardDeductionHours: 0,
    remainingRewardHours: 3.99, annualDeductionDays: 0.5,
  });
});

test('보상정보 누락·0·잘못된 값이면 계산식을 숨길 수 있도록 보상잔액을 0으로 반환한다', () => {
  for (const value of [undefined, null, '', 'invalid', 0, '0', -1, '보상휴가 : 0일 (0h)']) {
    assert.deepEqual(calculateLeaveDeduction(value, [day, morning]), {
      initialRewardHours: 0, rewardDeductionHours: 0,
      remainingRewardHours: 0, annualDeductionDays: 1.5,
    });
  }
});

test('시간이 없는 기존 일수 형식도 계산한다', () => {
  for (const value of [0.5, '0.5', '보상휴가 : 0.5일']) {
    assert.deepEqual(calculateLeaveDeduction(value, [morning]), {
      initialRewardHours: 4, rewardDeductionHours: 4,
      remainingRewardHours: 0, annualDeductionDays: 0,
    });
  }
});

test('연차가 아닌 휴가와 유효하지 않은 상세는 차감하지 않는다', () => {
  assert.deepEqual(calculateLeaveDeduction(reward, [
    { VA_TYPE: 'OD', PERIOD: 1 }, { VA_TYPE: 'VO', PERIOD: 1 },
    { VA_TYPE: 'VH', PERIOD: 1 }, { PERIOD: 1 },
    { ...day, PERIOD: null }, { ...day, PERIOD: 0 },
    { ...day, PERIOD: -1 }, { ...day, PERIOD: 'invalid' },
  ]), {
    initialRewardHours: 9.25, rewardDeductionHours: 0,
    remainingRewardHours: 9.25, annualDeductionDays: 0,
  });
});

test('상세 제거 시 차감값을 즉시 0으로 되돌리고 원본 상세는 변경하지 않는다', () => {
  const details = Object.freeze([Object.freeze({ ...day }), Object.freeze({ ...morning })]);
  calculateLeaveDeduction(reward, details);
  assert.deepEqual(details, [day, morning]);
  assert.deepEqual(calculateLeaveDeduction(reward, []), {
    initialRewardHours: 9.25, rewardDeductionHours: 0,
    remainingRewardHours: 9.25, annualDeductionDays: 0,
  });
});

const balance = (hours, start = '20260101', end = '20261231') => ({ REMAIN_TIME: hours, ISSUE_S_DATE: start, ISSUE_E_DATE: end });
const requested = (days, date = '20261210') => ({ VA_TYPE: days === 1 ? 'VY' : 'VM', PERIOD: days, VA_DATE: date });

test('완료 상세는 현재 잔액 없이 USE_GUBUN별 일수를 합산하고 혼합·미확인은 분리한다', () => {
  const result = getLeaveDeductionSummary(true, undefined, undefined, [
    { ...requested(1), USE_GUBUN: 'R' }, { ...requested(0.5), USE_GUBUN: 'G' },
    { ...requested(0.5), USE_GUBUN: 'B' }, { ...requested(1), USE_GUBUN: null },
    { VA_TYPE: 'OD', PERIOD: 2, USE_GUBUN: 'G' },
  ]);
  assert.deepEqual(result, { rewardDays: 1, annualDays: 0.5, mixedDays: 0.5, unknownDays: 1, otherDays: 2 });
});

test('미완료 상세는 기간별 잔액을 사용하며 항목 전체를 충당하지 못하면 연차로 계산한다', () => {
  const result = getLeaveDeductionSummary(false, 'E', [balance(4)], [requested(1), requested(0.5)]);
  assert.deepEqual(result, { rewardDays: 0.5, annualDays: 1, mixedDays: 0, unknownDays: 0, otherDays: 0 });
});

test('휴가일을 포함하는 보상 구간만 계산하고 시작·종료 경계를 포함하며 앞 구간부터 사용한다', () => {
  const rewards = Object.freeze([
    Object.freeze(balance(4, '20261210', '20261220')),
    Object.freeze(balance(4, '20261201', '20261210')),
    Object.freeze(balance(80, '20260101', '20261130')),
  ]);
  const result = getLeaveDeductionSummary(false, 'E', rewards, [requested(0.5, '20261210'), requested(0.5, '20261220')]);
  assert.equal(result.rewardDays, 1);
  assert.equal(result.annualDays, 0);
  assert.equal(rewards[0].REMAIN_TIME, 4);
  assert.equal(getLeaveDeductionSummary(false, 'E', rewards, [requested(0.5, '20261221')]).annualDays, 0.5);
});

test('회계년도는 잔액 조회 없이 연차로 계산하고 빈 보상 목록은 잔액 0으로 처리한다', () => {
  for (const [mode, rewards] of [['A', undefined], ['E', []]]) {
    assert.equal(getLeaveDeductionSummary(false, mode, rewards, [requested(1)]).annualDays, 1);
  }
});

test('조회 실패·잘못된 기간·잘못된 일수는 잔액 0이나 임의의 차감으로 표시하지 않는다', () => {
  for (const rewards of [undefined, [balance(null)], [balance('invalid')], [balance(4, '20260230')], [balance(4, '20261231', '20261201')]]) {
    assert.equal(getLeaveDeductionSummary(false, 'E', rewards, [requested(0.5)]), undefined);
  }
  assert.equal(getLeaveDeductionSummary(false, undefined, [], [requested(1)]), undefined);
  assert.equal(getLeaveDeductionSummary(false, 'E', [balance(4)], [requested(0.5, '20260230')]), undefined);
  assert.equal(getLeaveDeductionSummary(true, 'E', undefined, [{ ...requested(1), PERIOD: null }]), undefined);
  assert.equal(getLeaveDeductionSummary(false, 'E', undefined, [{ VA_TYPE: 'OD', PERIOD: 1 }]), undefined);
});
