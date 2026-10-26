import type { CommonCodeKey } from './personnelCommonCodes';

export type Option = { HQCODE: string; HQNAME: string };
export type FieldType = 'text' | 'textarea' | 'combo' | 'date' | 'file';
export type FieldConfig<T = any> = {
  key: keyof T;
  label: string;
  type?: FieldType;
  required?: boolean;
  placeholder?: string;
  commonCode?: CommonCodeKey;
  options?: Option[];
};

export const familyFields: FieldConfig[] = [
  { key: 'F_NAME', label: '이름', required: true },
  { key: 'F_RELATION', label: '관계', required: true },
  { key: 'BIRTHDAY', label: '생년월일', type: 'date' },
  {
    key: 'DISABLED_FLAG',
    label: '장애인',
    type: 'combo',
    commonCode: 'yesNo',
  },
  {
    key: 'FOREIGNER',
    label: '외국인여부',
    type: 'combo',
    commonCode: 'yesNo',
  },
];
export const careerFields: FieldConfig[] = [
  { key: 'FROM_DATE', label: '입사일자', type: 'date', required: true },
  { key: 'TO_DATE', label: '퇴직일자', type: 'date' },
  { key: 'COMPANY_NAME', label: '회사명', required: true },
  { key: 'POSITION', label: '직급' },
  { key: 'DUTY', label: '직책' },
  { key: 'JOB_DETAIL', label: '업무내용', type: 'textarea' },
  { key: 'ATTACH_NO', label: '첨부파일', type: 'file' },
  { key: 'REMARKS', label: '비고', type: 'textarea' },
];
export const educationFields: FieldConfig[] = [
  {
    key: 'SCHOOL_TYPE_NAME',
    label: '구분',
    type: 'combo',
    commonCode: 'educationType',
  },
  { key: 'SCHOOL_NAME', label: '학교명', required: true },
  { key: 'FROM_DATE', label: '입학일자', type: 'date', required: true },
  { key: 'TO_DATE', label: '졸업일자', type: 'date', required: true },
  { key: 'SUBJECT', label: '전공' },
  {
    key: 'COMPLETE_FLAG',
    label: '졸업구분',
    type: 'combo',
    commonCode: 'graduateType',
  },
  { key: 'ATTACH_NO', label: '첨부파일', type: 'file' },
];
// export const rewardFields: FieldConfig[] = [
//   { key: 'rewardDate', label: '포상일자', type: 'date', required: true },
//   {
//     key: 'contents',
//     label: '포상내용',
//     type: 'combo',
//     commonCode: 'rewardContents',
//   },
//   {
//     key: 'internalType',
//     label: '사내/사외',
//     type: 'combo',
//     commonCode: 'internalExternal',
//   },
//   {
//     key: 'rewardType',
//     label: '포상종류',
//     type: 'combo',
//     commonCode: 'rewardType',
//   },
//   { key: 'fileName', label: '첨부파일', type: 'file' },
//   { key: 'remark', label: '비고' },
// ];
export const certificateFields: FieldConfig[] = [
  {
    key: 'CERTI_GROUP',
    label: '자격증그룹',
    type: 'combo',
    commonCode: 'certificateGroup',
  },
  { key: 'CERTIFICATION', label: '자격증', required: true },
  { key: 'ISSUE_DATE', label: '발행일자', type: 'date', required: true },
  { key: 'ISSUE_PLACE', label: '발행기관' },
  { key: 'CERTIFICATE_NO', label: '자격증번호' },
  { key: 'EXPIRE_DATE', label: '만료일자', type: 'date' },
  { key: 'ATTACH_NO', label: '첨부파일', type: 'file' },
  { key: 'REMARKS', label: '비고' },
];
export const languageFields: FieldConfig[] = [
  { key: 'acquireDate', label: '취득일자', type: 'date', required: true },
  {
    key: 'LANGUAGE_CODE',
    label: '어학구분',
    type: 'combo',
    required: true,
    commonCode: 'languageType',
  },
  {
    key: 'LANGUAGE_LEVEL',
    label: '어학급수',
    type: 'combo',
    commonCode: 'languageGrade',
  },
  { key: 'LANGUAGE_LC', label: '어학 자격증', required: true },
  { key: 'ISSUE_PLACE', label: '발행기관' },
  { key: 'CERTIFICATE_NO', label: '자격증번호' },
  { key: 'EXPIRE_DATE', label: '만료일자', type: 'date' },
  { key: 'ATTACH_NO', label: '첨부파일', type: 'file' },
  { key: 'REMARKS', label: '비고' },
];
export const accountFields: FieldConfig[] = [
  {
    key: 'USE_GUBUN',
    label: '구분',
    type: 'combo',
    commonCode: 'accountType',
  },
  {
    key: 'BANK_NAME',
    label: '은행명',
    type: 'text',
    placeholder: '은행명을 입력해주세요.',
  },
  { key: 'ACCT_NO', label: '계좌번호', required: true },
  { key: 'DEPOSITOR', label: '예금주' },
  // @@ 컬럼 추가 필요
  { key: 'bankbookFileName', label: '통장사본', type: 'file' },
];
// export const assetFields: FieldConfig[] = [
//   { key: 'department', label: '부서명' },
//   { key: 'empId', label: '사번' },
//   { key: 'userName', label: '사용자' },
//   { key: 'assetName', label: '자산명', required: true },
//   { key: 'model', label: '모델종류' },
//   { key: 'serialNo', label: '일련번호(S/N)' },
//   { key: 'acquireMonth', label: '취득월', placeholder: 'YYYYMM' },
//   { key: 'assetNo', label: '자산번호' },
//   { key: 'assetGroupCode', label: '자산구분코드' },
//   { key: 'assetGroupName', label: '자산구분명' },
//   { key: 'assetCode', label: '자산코드' },
// ];
// export const appointmentFields: FieldConfig[] = [
//   { key: 'appointmentDate', label: '발령일자', type: 'date', required: true },
//   { key: 'type', label: '유형', required: true },
//   { key: 'department', label: '부서' },
//   { key: 'position', label: '직급' },
//   { key: 'duty', label: '직책' },
//   { key: 'work', label: '담당업무', type: 'textarea' },
// ];
