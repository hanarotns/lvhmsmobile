export type Option = { label: string; value: string };
export type FieldType = 'text' | 'textarea' | 'combo' | 'date' | 'file';

export type FieldConfig<T = any> = {
  key: keyof T;
  label: string;
  type?: FieldType;
  required?: boolean;
  placeholder?: string;
  options?: Option[];
};

export const genderOptions: Option[] = [
  { label: '남자', value: 'M' },
  { label: '여자', value: 'F' },
];
export const bloodTypeOptions: Option[] = [
  { label: 'A형', value: 'A' },
  { label: 'B형', value: 'B' },
  { label: 'O형', value: 'O' },
  { label: 'AB형', value: 'AB' },
];
export const yesNoOptions: Option[] = [
  { label: '예', value: 'Y' },
  { label: '아니오', value: 'N' },
];
export const lunarOptions: Option[] = [
  { label: '양력', value: 'N' },
  { label: '음력', value: 'Y' },
];
export const militaryOptions: Option[] = [
  { label: '필', value: 'Y' },
  { label: '미필', value: 'N' },
  { label: '면제', value: 'EXEMPT' },
];
export const veteranTypeOptions: Option[] = [
  { label: '해당없음', value: 'NONE' },
  { label: '국가유공자', value: 'NATIONAL' },
  { label: '보훈대상자', value: 'VETERAN' },
];
export const familyRelationOptions: Option[] = [
  { label: '부', value: 'FATHER' },
  { label: '모', value: 'MOTHER' },
  { label: '배우자', value: 'SPOUSE' },
  { label: '자녀', value: 'CHILD' },
  { label: '형제/자매', value: 'SIBLING' },
];
export const educationTypeOptions: Option[] = [
  { label: '고등학교', value: 'HIGH' },
  { label: '전문대학교', value: 'COLLEGE' },
  { label: '대학교', value: 'UNIVERSITY' },
  { label: '대학원', value: 'GRADUATE' },
];
export const graduateTypeOptions: Option[] = [
  { label: '졸업', value: 'GRADUATED' },
  { label: '재학', value: 'ATTENDING' },
  { label: '휴학', value: 'LEAVE' },
  { label: '중퇴', value: 'DROPOUT' },
];
export const internalExternalOptions: Option[] = [
  { label: '사내', value: 'INTERNAL' },
  { label: '사외', value: 'EXTERNAL' },
];
export const rewardContentsOptions: Option[] = [
  { label: '우수사원', value: 'EXCELLENT_EMPLOYEE' },
  { label: '장기근속', value: 'LONG_SERVICE' },
  { label: '프로젝트 우수', value: 'PROJECT' },
  { label: '기타', value: 'ETC' },
];
export const rewardTypeOptions: Option[] = [
  { label: '표창', value: 'COMMENDATION' },
  { label: '포상금', value: 'PRIZE' },
  { label: '감사장', value: 'APPRECIATION' },
  { label: '기타', value: 'ETC' },
];
export const certificateGroupOptions: Option[] = [
  { label: 'IT', value: 'IT' },
  { label: '회계/세무', value: 'ACCOUNTING' },
  { label: '물류', value: 'LOGISTICS' },
  { label: '안전', value: 'SAFETY' },
  { label: '기타', value: 'ETC' },
];
export const languageTypeOptions: Option[] = [
  { label: '영어', value: 'EN' },
  { label: '중국어', value: 'ZH' },
  { label: '일본어', value: 'JA' },
  { label: '기타', value: 'ETC' },
];
export const languageGradeOptions: Option[] = [
  { label: '상', value: 'HIGH' },
  { label: '중', value: 'MIDDLE' },
  { label: '하', value: 'LOW' },
];
export const accountTypeOptions: Option[] = [
  { label: '급여계좌', value: 'SALARY' },
  { label: '경비계좌', value: 'EXPENSE' },
];

export const dummyEmpInfo = {
  empId: 'KR20232328',
  empName: '박소희',
  department: '시스템개발팀',
  enterDate: '20230101',
  phone: '010-1234-5678',
  address: '서울특별시 강남구 테헤란로 123',
  email: 'test@test.com',
  residentNo: '930101-2123456',
  birthDate: '19930101',
  lunarYn: 'N',
  gender: 'F',
  bloodType: 'O',
  profileImage: '',
  etcFileName: '',
};

export const dummyMilitaryInfo = {
  veteranType: 'NONE',
  veteranYn: 'N',
  veteranNo: '',
  disabilityGrade: '',
  disabilityYn: 'N',
  disabilityDate: '',
  disabilityDetail: '',
  disabilityFileName: '',
  militaryType: 'Y',
  militaryExemptionReason: '',
  militaryStartDate: '',
  militaryEndDate: '',
};

export const dummyFamilyList = [
  {
    id: 1,
    name: '박OO',
    relation: 'FATHER',
    birthDate: '19650101',
    disabilityYn: 'N',
    foreignYn: 'N',
  },
];
export const dummyCareerList = [
  {
    id: 1,
    startDate: '20200101',
    endDate: '20221231',
    company: 'OO시스템',
    position: '사원',
    duty: '개발자',
    workDetail: 'SW 개발',
    fileName: '',
    remark: '',
  },
];
export const dummyEducationList = [
  {
    id: 1,
    type: 'UNIVERSITY',
    school: 'OO대학교',
    enterDate: '20150301',
    graduateDate: '20190228',
    major: '컴퓨터공학과',
    graduateType: 'GRADUATED',
    fileName: '',
  },
];
export const dummyRewardList = [
  {
    id: 1,
    rewardDate: '20250601',
    contents: 'PROJECT',
    internalType: 'INTERNAL',
    rewardType: 'COMMENDATION',
    fileName: '',
    remark: '',
  },
];
export const dummyCertificateList = [
  {
    id: 1,
    group: 'IT',
    name: '정보처리기사',
    issueDate: '20200301',
    organization: '한국산업인력공단',
    certificateNo: '',
    expireDate: '',
    fileName: '',
    remark: '',
  },
];
export const dummyLanguageList = [
  {
    id: 1,
    acquireDate: '20250510',
    languageType: 'EN',
    grade: 'HIGH',
    certificate: 'TOEIC',
    organization: 'ETS',
    certificateNo: '',
    expireDate: '20270510',
    fileName: '',
    remark: '',
  },
];
export const dummyAccountList = [
  {
    id: 1,
    type: 'SALARY',
    bank: '하나은행',
    accountNo: '12345678901234',
    accountHolder: '박소희',
    bankbookFileName: '',
  },
];
export const dummyAssetList = [
  {
    id: 1,
    department: '시스템개발팀',
    empId: 'KR20232328',
    userName: '박소희',
    assetName: '노트북',
    model: 'MacBook Pro 14',
    serialNo: 'C02XXXXXXX',
    acquireMonth: '202301',
    assetNo: 'ASSET-0001',
    assetGroupCode: 'PA',
    assetGroupName: 'OA기기',
    assetCode: 'PA02',
  },
];
export const dummyAppointmentList = [
  {
    id: 1,
    appointmentDate: '20250101',
    type: '승진',
    department: '시스템개발팀',
    position: '대리',
    duty: '',
    work: 'LV-VMS 모바일 개발',
  },
];

export const familyFields: FieldConfig[] = [
  { key: 'F_NAME', label: '이름', required: true },
  { key: 'F_RELATION', label: '관계', required: true },
  { key: 'BIRTHDAY', label: '생년월일', type: 'date' },
  {
    key: 'DISABLED_FLAG',
    label: '장애인',
    type: 'combo',
    options: yesNoOptions,
  },
  {
    key: 'FOREIGNER',
    label: '외국인여부',
    type: 'combo',
    options: yesNoOptions,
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
    options: educationTypeOptions,
  },
  { key: 'SCHOOL_NAME', label: '학교명', required: true },
  { key: 'FROM_DATE', label: '입학일자', type: 'date', required: true },
  { key: 'TO_DATE', label: '졸업일자', type: 'date', required: true },
  { key: 'SUBJECT', label: '전공' },
  {
    key: 'COMPLETE_FLAG',
    label: '졸업구분',
    type: 'combo',
    options: graduateTypeOptions,
  },
  { key: 'ATTACH_NO', label: '첨부파일', type: 'file' },
];
// export const rewardFields: FieldConfig[] = [
//   { key: 'rewardDate', label: '포상일자', type: 'date', required: true },
//   {
//     key: 'contents',
//     label: '포상내용',
//     type: 'combo',
//     options: rewardContentsOptions,
//   },
//   {
//     key: 'internalType',
//     label: '사내/사외',
//     type: 'combo',
//     options: internalExternalOptions,
//   },
//   {
//     key: 'rewardType',
//     label: '포상종류',
//     type: 'combo',
//     options: rewardTypeOptions,
//   },
//   { key: 'fileName', label: '첨부파일', type: 'file' },
//   { key: 'remark', label: '비고' },
// ];
export const certificateFields: FieldConfig[] = [
  {
    key: 'CERTI_GROUP',
    label: '자격증그룹',
    type: 'combo',
    options: certificateGroupOptions,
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
    options: languageTypeOptions,
  },
  {
    key: 'LANGUAGE_LEVEL',
    label: '어학급수',
    type: 'combo',
    options: languageGradeOptions,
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
    options: accountTypeOptions,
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
