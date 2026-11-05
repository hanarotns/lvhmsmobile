import { trMsg, useLanguageVersion } from '@/src/i18n';
import { useEmpStore } from '@/src/stores/empStore';
import { useLoginStore } from '@/src/stores/loginStore';
import { useMenuStore } from '@/src/stores/menuStore';
import { useSessionStore } from '@/src/stores/sessionStore';

import {
  KeyboardAwareScrollView,
  LVButton,
  LVLoadingIndicator,
  LVStyles,
  RefreshControl,
  SafeAreaView,
  Text,
} from '@/src/components';
import { Util } from '@/src/lib';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  // ScrollView,
  StyleSheet,
  // Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  ComboField,
  DateField,
  FileField,
  InputField,
} from '../components/PersonnelForm';
import RecordSection from '../components/RecordSection';
import {
  accountFields,
  careerFields,
  certificateFields,
  educationFields,
  familyFields,
  languageFields,
} from './data/personnelFields';

import * as EmpAction from './ActionEmp';

type SectionKey =
  | 'military'
  | 'family'
  | 'career'
  | 'education'
  | 'reward'
  | 'certificate'
  | 'language'
  | 'account'
  | 'asset'
  | 'appointment';
const formatResidentNo = (v: string) => {
  const n = v.replace(/\D/g, '').slice(0, 13);
  return n.length <= 6 ? n : `${n.slice(0, 6)}-${n.slice(6)}`;
};

export default function ETC010501() {
  useLanguageVersion();
  const loginInfo = useLoginStore((state) => state.loginInfo);
  const setLoginInfo = useLoginStore((state) => state.setLoginInfo);
  const sessionInfo = useSessionStore((state) => state.sessionInfo);
  const setSessionInfo = useSessionStore((state) => state.setSessionInfo);
  const menuInfo = useMenuStore((state) => state.menuInfo);
  const setMenuInfo = useMenuStore((state) => state.setMenuInfo);
  const empInfo = useEmpStore((state) => state.empInfo);
  const setEmpInfo = useEmpStore((state) => state.setEmpInfo);

  const [open, setOpen] = useState<SectionKey[]>([]);
  const [basicInfo, setBasicInfo] = useState<Record<string, any>>({});
  const [militaryInfo, setMilitaryInfo] = useState<Record<string, any>>({});
  const [familyList, setFamilyList] = useState<any[]>([]);
  const [careerList, setCareerList] = useState<any[]>([]);
  const [educationList, setEducationList] = useState<any[]>([]);
  const [certificateList, setCertificateList] = useState<any[]>([]);
  const [languageList, setLanguageList] = useState<any[]>([]);
  const [accountList, setAccountList] = useState<any[]>([]);

  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    mount();
  }, []);

  const mount = async () => {
    setLoading(true);

    const payload = {
      EMP_ID: empInfo?.EMP_ID,
      COMPANY_CODE: empInfo?.COMPANY_CODE,
    };
    // const res01 = await EmpAction.getSessionEmpInfo(); // @@ HMS 테이블 안쓰는지 확인
    const res02 = await EmpAction.get2(payload);
    const res03 = await EmpAction.getTBase(payload); // 그리드로 반환 됨.
    setBasicInfo({ ...res02, ...res03?.['0'] });
    const res04 = await EmpAction.getTBody(payload);
    setMilitaryInfo(res04?.['0'] ?? {});
    const res05 = await EmpAction.getTBankAcct(payload);
    setAccountList(res05);
    // const res06 = await EmpAction.getTAsset(payload); // @@ 회사자산
    // const res07 = await EmpAction.getTAppoint(payload); // @@ 발령
    const res08 = await EmpAction.getTFamily(payload);
    setFamilyList(res08);
    const res09 = await EmpAction.getTCareer(payload);
    setCareerList(res09);
    const res10 = await EmpAction.getTSchool(payload);
    setEducationList(res10);
    // const res11 = await EmpAction.getTAward(payload); // @@ 포상
    const res12 = await EmpAction.getTLicence(payload);
    setCertificateList(res12);
    const res13 = await EmpAction.getTLanguage(payload);
    setLanguageList(res13);
    const res14 = await EmpAction.getTEvaluation_Overseas(payload);
    setLanguageList(res14);

    setLoading(false);
  };

  const toggle = (k: SectionKey) =>
    setOpen((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));
  const update = (setter: any, i: number, k: string, v: string) =>
    setter((p: any[]) => p.map((x, n) => (n === i ? { ...x, [k]: v } : x)));
  const del = (setter: any, id: number) =>
    setter((p: any[]) => p.filter((x) => x.id !== id));

  const sections: any[] = [
    [
      'family',
      trMsg('MOBILE_000651', '가족'),
      familyList,
      familyFields,
      setFamilyList,
      () =>
        setFamilyList((p) => [
          ...p,
          {
            id: Date.now(),
            name: '',
            relation: '',
            birthDate: '',
            disabilityYn: 'N',
            foreignYn: 'N',
          },
        ]),
    ],
    [
      'career',
      trMsg('MOBILE_000573', '경력'),
      careerList,
      careerFields,
      setCareerList,
      () =>
        setCareerList((p) => [
          ...p,
          {
            id: Date.now(),
            startDate: '',
            endDate: '',
            company: '',
            position: '',
            duty: '',
            workDetail: '',
            fileName: '',
            remark: '',
          },
        ]),
    ],
    [
      'education',
      trMsg('MOBILE_000593', '학력'),
      educationList,
      educationFields,
      setEducationList,
      () =>
        setEducationList((p) => [
          ...p,
          {
            id: Date.now(),
            type: '',
            school: '',
            enterDate: '',
            graduateDate: '',
            major: '',
            graduateType: '',
            fileName: '',
          },
        ]),
    ],

    [
      'certificate',
      trMsg('MOBILE_000588', '자격증'),
      certificateList,
      certificateFields,
      setCertificateList,
      () =>
        setCertificateList((p) => [
          ...p,
          {
            id: Date.now(),
            group: '',
            name: '',
            issueDate: '',
            organization: '',
            certificateNo: '',
            expireDate: '',
            fileName: '',
            remark: '',
          },
        ]),
    ],
    [
      'language',
      trMsg('MOBILE_000652', '어학'),
      languageList,
      languageFields,
      setLanguageList,
      () =>
        setLanguageList((p) => [
          ...p,
          {
            id: Date.now(),
            acquireDate: '',
            languageType: '',
            grade: '',
            certificate: '',
            organization: '',
            certificateNo: '',
            expireDate: '',
            fileName: '',
            remark: '',
          },
        ]),
    ],
    [
      'account',
      trMsg('MOBILE_000522', '개인계좌'),
      accountList,
      accountFields,
      setAccountList,
      () =>
        setAccountList((p) => [
          ...p,
          {
            id: Date.now(),
            type: 'SALARY',
            bank: '',
            accountNo: '',
            accountHolder: basicInfo.empName,
            bankbookFileName: '',
          },
        ]),
    ],
  ];

  const save = async () => {
    setLoading(true);
    const result = await EmpAction.save({
      POR040113F202: basicInfo,
      POR040113TF3011: basicInfo,
      POR040113TF3012: {},
      POR040113TF310: militaryInfo,
      POR040113TG302: { data: familyList },
      POR040113TG303: { data: careerList },
      POR040113TG304: { data: educationList },
      POR040113TG305: { data: [] }, // 포상
      POR040113TG306: { data: [] }, // 징계
      POR040113TG307: { data: certificateList },
      POR040113TG308: { data: languageList },
      POR040113TG309: { data: [] }, // 교육
      POR040113TG311: { data: [] }, // 발령
      POR040113TG312: { data: [] }, // 연봉
      POR040113TG313: { data: [] }, // 직군
      POR040113TG314: { data: [] }, // 인사고과(해외)
      POR040113TG315: { data: [] }, // 회사자산
      POR040113TG316: { data: accountList },
      POR040113TG317: { data: [] }, // HR발령
    });
    setLoading(false);

    if (result?.TYPE === 1) {
      Util.toastMsg(trMsg('MOBILE_000135', '정상적으로 저장되었습니다.'), 'info');
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    setTimeout(() => {
      mount();
      setRefreshing(false);
    }, 1000);
  };

  return (
    <SafeAreaView edges={['bottom']} style={LVStyles.safeAreaView}>
      <KeyboardAwareScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps='handled'
        enableOnAndroid
        extraScrollHeight={180}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
      >
        <View style={{ ...s.container, ...s.content }}>
          <SectionHeader title={trMsg('MOBILE_000226', '기본정보')} />
          <View style={s.card}>
            <View style={s.profileArea}>
              <View style={s.profile}>
                <Ionicons name='person' size={40} color='#A7B0B9' />
              </View>
              <View style={s.profileText}>
                <Text style={s.empName}>{basicInfo?.EMP_NAME_KO}</Text>
                <Text style={s.sub}>{basicInfo?.EMP_ID}</Text>
                <Text style={s.department}>{basicInfo?.DEPT_NAME}</Text>
                <Text style={s.sub}>
                  {trMsg('MOBILE_000587', '입사일')} {Util.convertDateTime(basicInfo?.ENTER_DATE)}
                </Text>
              </View>
            </View>
            <View style={s.divider} />
            <InputField
              label={trMsg('MOBILE_000492', '휴대전화')}
              required
              value={basicInfo?.MOBILE_NO}
              keyboardType='phone-pad'
              onChange={(MOBILE_NO) =>
                setBasicInfo((p) => ({ ...p, MOBILE_NO }))
              }
            />
            <InputField
              label={trMsg('MOBILE_000640', '현주소')}
              required
              value={basicInfo?.HOME_ADDRESS}
              onChange={(HOME_ADDRESS) =>
                setBasicInfo((p) => ({ ...p, HOME_ADDRESS }))
              }
            />
            <InputField
              label={trMsg('MOBILE_000585', '이메일')}
              required
              value={basicInfo?.EMAIL}
              keyboardType='email-address'
              onChange={(EMAIL) => setBasicInfo((p) => ({ ...p, EMAIL }))}
            />
            <InputField
              label={trMsg('MOBILE_000634', '주민등록번호')}
              required
              value={basicInfo?.REGIENT_NO}
              keyboardType='number-pad'
              maxLength={14}
              onChange={(v) =>
                setBasicInfo((p) => ({
                  ...p,
                  REGIENT_NO: formatResidentNo(v),
                }))
              }
            />
            <ComboField
              label={trMsg('MOBILE_000581', '성별')}
              value={basicInfo?.GENDER}
              commonCode='gender'
              onChange={(GENDER) => setBasicInfo((p) => ({ ...p, GENDER }))}
            />
            <ComboField
              label={trMsg('MOBILE_000641', '혈액형')}
              value={basicInfo?.BLOOD_TYPE}
              commonCode='bloodType'
              onChange={(BLOOD_TYPE) =>
                setBasicInfo((p) => ({ ...p, BLOOD_TYPE }))
              }
            />
            {/* @@ 추후 추가 @@ */}
            <FileField
              label={trMsg('MOBILE_000228', '기타 첨부파일')}
              fileName={basicInfo?.etcFileName}
              onChange={(etcFileName) =>
                setBasicInfo((p) => ({ ...p, etcFileName }))
              }
            />
          </View>

          <SectionHeader title={trMsg('MOBILE_000327', '세부정보')} />
          <SimpleAccordion
            title={trMsg('MOBILE_000348', '신체 / 병역')}
            isOpen={open.includes('military')}
            onPress={() => toggle('military')}
          >
            <SubTitle title={trMsg('MOBILE_000284', '보훈정보')} />
            {/* @@ 추후 추가 @@ */}
            <ComboField
              label={trMsg('MOBILE_000604', '보훈종류')}
              value={militaryInfo.veteranType}
              commonCode='veteranType'
              onChange={(veteranType) =>
                setMilitaryInfo((p) => ({ ...p, veteranType }))
              }
            />
            <ComboField
              label={trMsg('MOBILE_000603', '보훈여부')}
              value={militaryInfo?.MERITS_FLAG}
              commonCode='yesNo'
              onChange={(MERITS_FLAG) =>
                setMilitaryInfo((p) => ({ ...p, MERITS_FLAG }))
              }
            />
            <InputField
              label={trMsg('MOBILE_000602', '보훈번호')}
              value={militaryInfo?.MERITS_NO}
              onChange={(MERITS_NO) =>
                setMilitaryInfo((p) => ({ ...p, MERITS_NO }))
              }
            />
            <SubTitle title={trMsg('MOBILE_000422', '장애정보')} />
            <InputField
              label={trMsg('MOBILE_000626', '장애등급')}
              value={militaryInfo.DISABLED_LEVEL}
              onChange={(DISABLED_LEVEL) =>
                setMilitaryInfo((p) => ({ ...p, DISABLED_LEVEL }))
              }
            />
            <ComboField
              label={trMsg('MOBILE_000627', '장애유무')}
              value={militaryInfo.DISABLED_FLAG}
              commonCode='yesNo'
              onChange={(DISABLED_FLAG) =>
                setMilitaryInfo((p) => ({ ...p, DISABLED_FLAG }))
              }
            />
            <DateField
              label={trMsg('MOBILE_000421', '장애인정일')}
              value={militaryInfo.DISABILITY_RECOGNITION_DATE}
              onChange={(DISABILITY_RECOGNITION_DATE) =>
                setMilitaryInfo((p) => ({ ...p, DISABILITY_RECOGNITION_DATE }))
              }
            />
            <InputField
              label={trMsg('MOBILE_000625', '장애내역')}
              value={militaryInfo.DISABLED_DETAIL}
              multiline
              onChange={(DISABLED_DETAIL) =>
                setMilitaryInfo((p) => ({ ...p, DISABLED_DETAIL }))
              }
            />
            <FileField
              label={trMsg('MOBILE_000420', '장애내역 첨부')}
              fileName={militaryInfo.DISABLED_ATTACH_NO}
              onChange={(DISABLED_ATTACH_NO) =>
                setMilitaryInfo((p) => ({ ...p, DISABLED_ATTACH_NO }))
              }
            />
            <SubTitle title={trMsg('MOBILE_000283', '병역정보')} />
            <ComboField
              label={trMsg('MOBILE_000601', '병역')}
              value={militaryInfo.MILITARY_SERVICE}
              commonCode='military'
              onChange={(MILITARY_SERVICE) =>
                setMilitaryInfo((p) => ({ ...p, MILITARY_SERVICE }))
              }
            />
            <InputField
              label={trMsg('MOBILE_000280', '병역 면제사유')}
              value={militaryInfo.EXEMPTION_REASON}
              placeholder={trMsg('MOBILE_000258', '면제인 경우 입력해주세요.')}
              onChange={(EXEMPTION_REASON) =>
                setMilitaryInfo((p) => ({ ...p, EXEMPTION_REASON }))
              }
            />
            <DateField
              label={trMsg('MOBILE_000281', '병역 시작일')}
              value={militaryInfo.MILITARY_S_DATE}
              onChange={(MILITARY_S_DATE) =>
                setMilitaryInfo((p) => ({ ...p, MILITARY_S_DATE }))
              }
            />
            <DateField
              label={trMsg('MOBILE_000282', '병역 종료일')}
              value={militaryInfo.MILITARY_E_DATE}
              onChange={(MILITARY_E_DATE) =>
                setMilitaryInfo((p) => ({ ...p, MILITARY_E_DATE }))
              }
            />
          </SimpleAccordion>

          {sections.map(([key, title, data, fields, setter, add]) => (
            <RecordSection
              key={key}
              title={title}
              data={data}
              fields={fields}
              isOpen={open.includes(key)}
              onToggle={() => toggle(key)}
              onAdd={add}
              onChange={(i, k, v) => update(setter, i, k, v)}
              onDelete={(id) => del(setter, id)}
            />
          ))}
          <View style={{ height: 100 }} />
        </View>
      </KeyboardAwareScrollView>
      <View style={LVStyles.bottomButtonView}>
        <LVButton
          title={trMsg('MOBILE_000568', '저장')}
          onPress={save}
          buttonStyle={LVStyles.defaultButton}
        />
      </View>

      {open.length > 0 && (
        <TouchableOpacity style={s.collapse} onPress={() => setOpen([])}>
          <MaterialCommunityIcons
            name='arrow-collapse-vertical'
            size={18}
            color='#FFF'
          />
          <Text style={s.collapseText}>{trMsg('MOBILE_000428', '전체 접기')}</Text>
        </TouchableOpacity>
      )}
      {loading && <LVLoadingIndicator />}
    </SafeAreaView>
  );
}

const SectionHeader = ({ title }: { title: string }) => (
  <Text style={s.sectionHeader}>{title}</Text>
);
const SubTitle = ({ title }: { title: string }) => (
  <View style={s.subTitleArea}>
    <View style={s.bar} />
    <Text style={s.subTitle}>{title}</Text>
  </View>
);
const SimpleAccordion = ({
  title,
  isOpen,
  onPress,
  children,
}: {
  title: string;
  isOpen: boolean;
  onPress: () => void;
  children: React.ReactNode;
}) => (
  <View style={s.accordion}>
    <TouchableOpacity style={s.accHeader} onPress={onPress}>
      <Text style={s.accTitle}>{title}</Text>
      <Ionicons
        name={isOpen ? 'chevron-up' : 'chevron-down'}
        size={20}
        color='#7F8994'
      />
    </TouchableOpacity>
    {isOpen && <View style={s.accContent}>{children}</View>}
  </View>
);

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F6F8' },
  content: { padding: 16 },
  sectionHeader: {
    marginTop: 8,
    marginBottom: 10,
    fontSize: 18,
    fontWeight: '800',
    color: '#22272E',
  },
  card: { padding: 18, borderRadius: 14, backgroundColor: '#FFF' },
  profileArea: { flexDirection: 'row', alignItems: 'center' },
  profile: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF1F4',
  },
  profileText: { flex: 1, marginLeft: 16 },
  empName: { fontSize: 20, fontWeight: '700', color: '#22272E' },
  sub: { marginTop: 4, fontSize: 12, color: '#89919A' },
  department: { marginTop: 6, fontSize: 12, color: '#416F9B' },
  divider: { height: 1, marginTop: 18, backgroundColor: '#E7EAED' },
  accordion: {
    marginTop: 10,
    borderRadius: 12,
    backgroundColor: '#FFF',
    overflow: 'hidden',
  },
  accHeader: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
  accTitle: { fontSize: 16, fontWeight: '700', color: '#292E34' },
  accContent: {
    paddingHorizontal: 18,
    paddingBottom: 18,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2E6EA',
  },
  subTitleArea: { flexDirection: 'row', alignItems: 'center', marginTop: 18 },
  bar: {
    width: 3,
    height: 14,
    marginRight: 7,
    borderRadius: 2,
    backgroundColor: '#456D94',
  },
  subTitle: { fontSize: 14, fontWeight: '700', color: '#45698D' },
  save: {
    height: 52,
    marginTop: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#3978B5',
  },
  saveText: { fontSize: 15, fontWeight: '700', color: '#FFF' },
  collapse: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderRadius: 23,
    backgroundColor: '#354A5F',
  },
  collapseText: {
    marginLeft: 6,
    fontSize: 13,
    fontWeight: '700',
    color: '#FFF',
  },
});
