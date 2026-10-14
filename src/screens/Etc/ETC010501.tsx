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
  formatDisplayDate,
  InputField,
} from '../components/PersonnelForm';
import RecordSection from '../components/RecordSection';
import {
  accountFields,
  bloodTypeOptions,
  careerFields,
  certificateFields,
  dummyAccountList,
  dummyCareerList,
  dummyCertificateList,
  dummyEducationList,
  dummyEmpInfo,
  dummyFamilyList,
  dummyLanguageList,
  dummyMilitaryInfo,
  educationFields,
  familyFields,
  genderOptions,
  languageFields,
  lunarOptions,
  militaryOptions,
  veteranTypeOptions,
  yesNoOptions,
} from './data/personnelData';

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
  const loginInfo = useLoginStore((state) => state.loginInfo);
  const setLoginInfo = useLoginStore((state) => state.setLoginInfo);
  const sessionInfo = useSessionStore((state) => state.sessionInfo);
  const setSessionInfo = useSessionStore((state) => state.setSessionInfo);
  const menuInfo = useMenuStore((state) => state.menuInfo);
  const setMenuInfo = useMenuStore((state) => state.setMenuInfo);
  const empInfo = useEmpStore((state) => state.empInfo);
  const setEmpInfo = useEmpStore((state) => state.setEmpInfo);

  const [open, setOpen] = useState<SectionKey[]>([]);
  const [basicInfo, setBasicInfo] = useState(dummyEmpInfo);
  const [militaryInfo, setMilitaryInfo] = useState(dummyMilitaryInfo);
  const [familyList, setFamilyList] = useState(dummyFamilyList);
  const [careerList, setCareerList] = useState(dummyCareerList);
  const [educationList, setEducationList] = useState(dummyEducationList);
  const [certificateList, setCertificateList] = useState(dummyCertificateList);
  const [languageList, setLanguageList] = useState(dummyLanguageList);
  const [accountList, setAccountList] = useState(dummyAccountList);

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
    const res03 = await EmpAction.getTBase(payload);
    const res04 = await EmpAction.getTBody(payload);
    const res05 = await EmpAction.getTBankAcct(payload);
    // const res06 = await EmpAction.getTAsset(payload); // @@ 회사자산
    // const res07 = await EmpAction.getTAppoint(payload); // @@ 발령
    const res08 = await EmpAction.getTFamily(payload);
    const res09 = await EmpAction.getTCareer(payload);
    const res10 = await EmpAction.getTSchool(payload);
    // const res11 = await EmpAction.getTAward(payload); // @@ 포상
    const res12 = await EmpAction.getTLicence(payload);
    const res13 = await EmpAction.getTLanguage(payload);
    const res14 = await EmpAction.getTEvaluation_Overseas(payload);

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
      '가족',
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
      '경력',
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
      '학력',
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
      '자격증',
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
      '어학',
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
      '개인계좌',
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

  const save = () =>
    console.log(
      JSON.stringify(
        {
          basicInfo,
          militaryInfo,
          familyList,
          careerList,
          educationList,
          certificateList,
          languageList,
          accountList,
        },
        null,
        2,
      ),
    );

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
          <SectionHeader title='기본정보' />
          <View style={s.card}>
            <View style={s.profileArea}>
              <View style={s.profile}>
                <Ionicons name='person' size={40} color='#A7B0B9' />
              </View>
              <View style={s.profileText}>
                <Text style={s.empName}>{basicInfo.empName}</Text>
                <Text style={s.sub}>{basicInfo.empId}</Text>
                <Text style={s.department}>{basicInfo.department}</Text>
                <Text style={s.sub}>
                  입사일 {formatDisplayDate(basicInfo.enterDate)}
                </Text>
              </View>
            </View>
            <View style={s.divider} />
            <InputField
              label='휴대전화'
              required
              value={basicInfo.phone}
              keyboardType='phone-pad'
              onChange={(phone) => setBasicInfo((p) => ({ ...p, phone }))}
            />
            <InputField
              label='현주소'
              required
              value={basicInfo.address}
              onChange={(address) => setBasicInfo((p) => ({ ...p, address }))}
            />
            <InputField
              label='이메일'
              required
              value={basicInfo.email}
              keyboardType='email-address'
              onChange={(email) => setBasicInfo((p) => ({ ...p, email }))}
            />
            <InputField
              label='주민등록번호'
              required
              value={basicInfo.residentNo}
              keyboardType='number-pad'
              maxLength={14}
              onChange={(v) =>
                setBasicInfo((p) => ({
                  ...p,
                  residentNo: formatResidentNo(v),
                }))
              }
            />
            <DateField
              label='생년월일'
              required
              value={basicInfo.birthDate}
              onChange={(birthDate) =>
                setBasicInfo((p) => ({ ...p, birthDate }))
              }
            />
            <ComboField
              label='생년월일 구분'
              value={basicInfo.lunarYn}
              options={lunarOptions}
              onChange={(lunarYn) => setBasicInfo((p) => ({ ...p, lunarYn }))}
            />
            <ComboField
              label='성별'
              value={basicInfo.gender}
              options={genderOptions}
              onChange={(gender) => setBasicInfo((p) => ({ ...p, gender }))}
            />
            <ComboField
              label='혈액형'
              value={basicInfo.bloodType}
              options={bloodTypeOptions}
              onChange={(bloodType) =>
                setBasicInfo((p) => ({ ...p, bloodType }))
              }
            />
            <FileField
              label='기타 첨부파일'
              fileName={basicInfo.etcFileName}
              onChange={(etcFileName) =>
                setBasicInfo((p) => ({ ...p, etcFileName }))
              }
            />
          </View>

          <SectionHeader title='세부정보' />
          <SimpleAccordion
            title='신체 / 병역'
            isOpen={open.includes('military')}
            onPress={() => toggle('military')}
          >
            <SubTitle title='보훈정보' />
            <ComboField
              label='보훈종류'
              value={militaryInfo.veteranType}
              options={veteranTypeOptions}
              onChange={(veteranType) =>
                setMilitaryInfo((p) => ({ ...p, veteranType }))
              }
            />
            <ComboField
              label='보훈여부'
              value={militaryInfo.veteranYn}
              options={yesNoOptions}
              onChange={(veteranYn) =>
                setMilitaryInfo((p) => ({ ...p, veteranYn }))
              }
            />
            <InputField
              label='보훈번호'
              value={militaryInfo.veteranNo}
              onChange={(veteranNo) =>
                setMilitaryInfo((p) => ({ ...p, veteranNo }))
              }
            />
            <SubTitle title='장애정보' />
            <InputField
              label='장애등급'
              value={militaryInfo.disabilityGrade}
              onChange={(disabilityGrade) =>
                setMilitaryInfo((p) => ({ ...p, disabilityGrade }))
              }
            />
            <ComboField
              label='장애유무'
              value={militaryInfo.disabilityYn}
              options={yesNoOptions}
              onChange={(disabilityYn) =>
                setMilitaryInfo((p) => ({ ...p, disabilityYn }))
              }
            />
            <DateField
              label='장애인정일'
              value={militaryInfo.disabilityDate}
              onChange={(disabilityDate) =>
                setMilitaryInfo((p) => ({ ...p, disabilityDate }))
              }
            />
            <InputField
              label='장애내역'
              value={militaryInfo.disabilityDetail}
              multiline
              onChange={(disabilityDetail) =>
                setMilitaryInfo((p) => ({ ...p, disabilityDetail }))
              }
            />
            <FileField
              label='장애내역 첨부'
              fileName={militaryInfo.disabilityFileName}
              onChange={(disabilityFileName) =>
                setMilitaryInfo((p) => ({ ...p, disabilityFileName }))
              }
            />
            <SubTitle title='병역정보' />
            <ComboField
              label='병역'
              value={militaryInfo.militaryType}
              options={militaryOptions}
              onChange={(militaryType) =>
                setMilitaryInfo((p) => ({ ...p, militaryType }))
              }
            />
            <InputField
              label='병역 면제사유'
              value={militaryInfo.militaryExemptionReason}
              placeholder='면제인 경우 입력해주세요.'
              onChange={(militaryExemptionReason) =>
                setMilitaryInfo((p) => ({ ...p, militaryExemptionReason }))
              }
            />
            <DateField
              label='병역 시작일'
              value={militaryInfo.militaryStartDate}
              onChange={(militaryStartDate) =>
                setMilitaryInfo((p) => ({ ...p, militaryStartDate }))
              }
            />
            <DateField
              label='병역 종료일'
              value={militaryInfo.militaryEndDate}
              onChange={(militaryEndDate) =>
                setMilitaryInfo((p) => ({ ...p, militaryEndDate }))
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
          title={'저장'}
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
          <Text style={s.collapseText}>전체 접기</Text>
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
