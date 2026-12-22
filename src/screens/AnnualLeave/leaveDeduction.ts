type LeaveDetail = {
  VA_TYPE?: string;
  VA_DATE?: string;
  USE_GUBUN?: string | null;
  PERIOD?: number | string | null;
};

export type RewardBalance = {
  ISSUE_S_DATE?: string | null;
  ISSUE_E_DATE?: string | null;
  REMAIN_TIME?: number | string | null;
};

// 상세의 표시는 완료 문서의 저장 구분과 미완료 문서의 현재 잔액을 구분한다.
export function getLeaveDeductionSummary(
  approved: boolean,
  annualYearGubun: unknown,
  rewards: readonly RewardBalance[] | undefined,
  details: readonly LeaveDetail[],
) {
  const result = { rewardDays: 0, annualDays: 0, mixedDays: 0, unknownDays: 0, otherDays: 0 };
  const annualDetails = details.filter(row => ['VY', 'VM', 'VA'].includes(row.VA_TYPE ?? ''));
  if (!annualDetails.length) return undefined;
  for (const row of details) {
    const period = row.PERIOD == null || row.PERIOD === '' ? NaN : Number(row.PERIOD);
    if (!Number.isFinite(period) || period < 0) return undefined;
    if (!annualDetails.includes(row)) result.otherDays += period;
  }
  if (approved) {
    for (const row of annualDetails) {
      const days = Number(row.PERIOD);
      if (row.USE_GUBUN === 'R') result.rewardDays += days;
      else if (row.USE_GUBUN === 'G') result.annualDays += days;
      else if (row.USE_GUBUN === 'B') result.mixedDays += days;
      else result.unknownDays += days;
    }
    return result;
  }
  if (annualYearGubun !== 'A' && annualYearGubun !== 'E') return undefined;
  if (annualYearGubun === 'A') {
    result.annualDays = annualDetails.reduce((sum, row) => sum + Number(row.PERIOD), 0);
    return result;
  }
  if (!rewards) return undefined;
  const isDate = (value: unknown): value is string => {
    if (typeof value !== 'string' || !/^\d{8}$/.test(value)) return false;
    const year = Number(value.slice(0, 4)), month = Number(value.slice(4, 6)), day = Number(value.slice(6, 8));
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  };
  const balances = [];
  for (const row of rewards) {
    if (row.REMAIN_TIME == null || row.REMAIN_TIME === '') return undefined;
    const hours = Number(row.REMAIN_TIME);
    if (!Number.isFinite(hours)) return undefined;
    if (hours <= 0) continue;
    if (!isDate(row.ISSUE_S_DATE) || !isDate(row.ISSUE_E_DATE) || row.ISSUE_S_DATE > row.ISSUE_E_DATE) return undefined;
    balances.push({ start: row.ISSUE_S_DATE, end: row.ISSUE_E_DATE, units: Math.round(hours * 100) });
  }
  balances.sort((a, b) => a.start.localeCompare(b.start));
  // DB 커서는 상세 순서가 정해져 있지 않으므로 화면의 조회 순서로 예상한다.
  for (const row of annualDetails) {
    if (!isDate(row.VA_DATE)) return undefined;
    const days = Number(row.PERIOD), required = Math.round(days * 8 * 100);
    const available = balances.filter(balance => balance.start <= row.VA_DATE! && row.VA_DATE! <= balance.end);
    if (available.reduce((sum, balance) => sum + balance.units, 0) < required) {
      result.annualDays += days;
      continue;
    }
    let remaining = required;
    for (const balance of available) {
      const used = Math.min(remaining, balance.units);
      balance.units -= used;
      remaining -= used;
    }
    result.rewardDays += days;
  }
  return result;
}

function getRewardHours(rewardQty: number | string | null | undefined) {
  // 설명 문자열의 일수는 표시용이므로, 실제 차감에 사용하는 시간을 우선한다.
  const hours = typeof rewardQty === 'string'
    ? rewardQty.match(/(-?\d+(?:\.\d+)?)\s*h\b/i)?.[1]
    : undefined;
  const days = typeof rewardQty === 'string'
    ? rewardQty.match(/(-?\d+(?:\.\d+)?)\s*일/)?.[1]
    : undefined;
  const value = hours !== undefined
    ? Number(hours)
    : Number(days ?? rewardQty) * 8;

  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function calculateLeaveDeduction(
  rewardQty: number | string | null | undefined,
  details: readonly LeaveDetail[],
) {
  // 트리거의 NUMBER(4,2) 시간 연산처럼 소수 둘째 자리까지 계산한다.
  const initialRewardUnits = Math.round(getRewardHours(rewardQty) * 100);
  let remainingRewardUnits = initialRewardUnits;
  let annualDeductionDays = 0;

  // 화면의 상세 순서대로 예상한다. DB 커서에는 처리 순서를 정하는 ORDER BY가 없다.
  for (const detail of details) {
    if (!['VY', 'VM', 'VA'].includes(detail.VA_TYPE ?? '')) continue;

    const period = Number(detail.PERIOD);
    if (!Number.isFinite(period) || period <= 0) continue;

    const requiredUnits = Math.round(period * 8 * 100);
    if (remainingRewardUnits >= requiredUnits) {
      remainingRewardUnits -= requiredUnits;
    } else {
      // 보상시간이 부족한 상세는 연차에서 전부 차감하며 보상잔액을 유지한다.
      annualDeductionDays += period;
    }
  }

  return {
    initialRewardHours: initialRewardUnits / 100,
    rewardDeductionHours: (initialRewardUnits - remainingRewardUnits) / 100,
    remainingRewardHours: remainingRewardUnits / 100,
    annualDeductionDays,
  };
}
