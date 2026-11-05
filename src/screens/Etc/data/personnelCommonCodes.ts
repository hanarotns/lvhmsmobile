import { trMsg } from '@/src/i18n';
import * as COMAction from '../../Common/Action';
import type { Option } from './personnelFields';

type CommonCodeConfig =
  | { source: 'api'; codeId: string; params: Record<string, string> }
  | { source: 'static'; options: Option[] };

// null인 항목은 실제 API 조회 조건 확인 후 입력해주세요.
// API: { source: 'api', codeId: 'PC0021', params: { GCODE: 'GENDER' } }
// 고정값: { source: 'static', options: [{ HQCODE: 'Y', HQNAME: '예' }] }
export const personnelCommonCodes = {
  bloodType: {
    source: 'api',
    codeId: 'PC0021',
    params: { GCODE: 'BLOOD_TYPE' },
  },
  gender: { source: 'api', codeId: 'PC0021', params: { GCODE: 'GENDER' } },
  veteranType: {
    source: 'api',
    codeId: 'PC0021',
    params: { GCODE: 'MERITS_CODE' },
  },
  yesNo: {
    source: 'static',
    options: [
      { HQCODE: 'Y', get HQNAME() { return trMsg('MOBILE_000006', '예'); } },
      { HQCODE: 'N', get HQNAME() { return trMsg('MOBILE_000005', '아니오'); } },
    ],
  },
  military: {
    source: 'api',
    codeId: 'PC0021',
    params: { GCODE: 'MILITARY_SERVICE' },
  },
  educationType: {
    source: 'api',
    codeId: 'PC0001',
    params: { GCODE: 'SCHOOL_TYPE' },
  },
  graduateType: {
    source: 'static',
    options: [
      { HQCODE: 'Y', get HQNAME() { return trMsg('MOBILE_000006', '예'); } },
      { HQCODE: 'N', get HQNAME() { return trMsg('MOBILE_000005', '아니오'); } },
    ],
  },
  certificateGroup: {
    source: 'api',
    codeId: 'PC0021',
    params: { GCODE: 'CERTI_GROUP' },
  },
  languageType: {
    source: 'api',
    codeId: 'PC0021',
    params: { GCODE: 'LANGUAGE_CODE' },
  },
  languageGrade: {
    source: 'api',
    codeId: 'PC0021',
    params: { GCODE: 'LANGUAGE_LEVEL' },
  },
  accountType: {
    source: 'api',
    codeId: 'PC0001',
    params: { GCODE: 'ACCT_USE_GUBUN' },
  },
  // rewardContents: null,
  // internalExternal: null,
  // rewardType: null,
} satisfies Record<string, CommonCodeConfig | null>;

export type CommonCodeKey = keyof typeof personnelCommonCodes;

// 고정값은 첫 렌더링에서도 바로 이름을 표시합니다. API 호출은 없습니다.
export function getPersonnelStaticOptions(
  key?: CommonCodeKey,
): Option[] | undefined {
  const config: CommonCodeConfig | null = key
    ? personnelCommonCodes[key]
    : null;
  return config?.source === 'static' ? config.options : undefined;
}

// API형은 ComboField를 눌렀을 때만 호출합니다.
export async function loadPersonnelCommonCode(
  key: CommonCodeKey,
): Promise<Option[]> {
  const config: CommonCodeConfig | null = personnelCommonCodes[key];
  if (!config) {
    throw new Error(trMsg('MOBILE_000519', '현재 선택 목록을 사용할 수 없습니다.'));
  }
  if (config.source === 'static') return config.options;
  const result = await COMAction.getCode('code', config.codeId, config.params);
  if (
    !Array.isArray(result) ||
    !result.every(
      (item) =>
        item != null &&
        typeof item.HQCODE === 'string' &&
        typeof item.HQNAME === 'string',
    )
  ) {
    throw new Error(trMsg('MOBILE_000516', '목록을 불러오지 못했습니다. 다시 시도해주세요.'));
  }
  return result;
}
