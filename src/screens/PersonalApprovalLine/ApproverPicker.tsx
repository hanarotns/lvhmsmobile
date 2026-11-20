import {
  Icon,
  LVButton,
  LVNoData,
  SafeAreaProvider,
  SafeAreaView,
  Text,
} from '@/src/components';
import { trMsg, useLanguageVersion } from '@/src/i18n';
import { useEmpStore } from '@/src/stores/empStore';
import { Input } from '@ui-kitten/components';
import dayjs from 'dayjs';
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Action from './Action';

export type Approver = {
  EMP_ID: string;
  EMP_NAME: string;
  COMPANY_CODE: string;
  DEPT_CODE: string;
  DEPT_NAME: string;
  POSITION_NAME?: string;
  AP_TYPE?: string;
};

type Department = {
  code: string;
  name: string;
  parentCode: string;
  level: number;
};
type PeopleQuery = { name: string } | { department: Department };
type Result<T> =
  | { status: 'loading' | 'error' }
  | { status: 'ready'; rows: T[] };
type Tab = 'name' | 'organization';

const getRootDepartments = (departments: Department[]) => {
  const codes = new Set(departments.map((row) => row.code));
  return departments.filter(
    (row) => row.code === row.parentCode || !codes.has(row.parentCode),
  );
};

const ApproverPicker = ({
  onCancel,
  onSelect,
}: {
  onCancel: () => void;
  onSelect: (person: Approver) => void;
}) => {
  useLanguageVersion();
  const company = useEmpStore((state) => state.empInfo?.COMPANY_CODE);
  const employeeId = useEmpStore((state) => state.empInfo?.EMP_ID);
  const [baseMonth] = useState(() => Number(dayjs().format('YYYYMM')));
  const [tab, setTab] = useState<Tab>('name');
  const [name, setName] = useState('');
  const [filter, setFilter] = useState('');
  const [organization, setOrganization] = useState<Result<Department> | null>(
    null,
  );
  const [path, setPath] = useState<Department[]>([]);
  const [query, setQuery] = useState<PeopleQuery | null>(null);
  const [people, setPeople] = useState<Result<Approver> | null>(null);
  const [selected, setSelected] = useState<Approver | null>(null);
  const peopleRequestId = useRef(0);
  const organizationRequest = useRef<Promise<Department[]> | null>(null);
  const companyPeopleRequest = useRef<Promise<Approver[]> | null>(null);

  const departments = organization?.status === 'ready' ? organization.rows : [];
  const department = path.at(-1);
  const visibleDepartments = department
    ? departments.filter(
        (row) =>
          row.parentCode === department.code &&
          !path.some((node) => node.code === row.code),
      )
    : getRootDepartments(departments);
  const filterText = filter.trim().toLowerCase();
  const visiblePeople =
    people?.status === 'ready'
      ? people.rows.filter((person) =>
          person.EMP_NAME.toLowerCase().includes(filterText),
        )
      : [];

  const loadOrganization = async () => {
    if (organizationRequest.current) return organizationRequest.current;
    setOrganization({ status: 'loading' });
    organizationRequest.current = Action.get({
      BASE_MONTH: baseMonth,
      COMPANY_CODE: company,
    })
      .then((response) =>
        response.map((row) => ({
          code: row.ORG_CODE,
          name: row.ORG_NAME_LC,
          parentCode: row.PARENTS_ORG_CODE,
          level: row.LEVEL,
        })),
      )
      .then((rows) => {
        setOrganization({ status: 'ready', rows });
        return rows;
      })
      .catch((error) => {
        organizationRequest.current = null;
        setOrganization({ status: 'error' });
        throw error;
      });
    return organizationRequest.current;
  };

  const resetPeople = () => {
    peopleRequestId.current += 1;
    setQuery(null);
    setPeople(null);
    setSelected(null);
    setFilter('');
  };

  const fetchDepartmentPeople = async (
    department: Department,
  ): Promise<Approver[]> => {
    const rows = await Action.getEmpList({
      BASE_MONTH: baseMonth,
      COMPANY_CODE: company,
      ORG_CODE: department.code,
      ORG_NAME: department.name,
      LEVEL: department.level,
    });
    return rows.map((row) => ({
      EMP_ID: row.EMP_ID,
      EMP_NAME: row.NAME_LOC,
      COMPANY_CODE: row.COMPANY_CODE || company,
      DEPT_CODE: row.DEPT_CODE,
      DEPT_NAME: row.DEPT_NAME,
      POSITION_NAME: row.JOB_LEVEL_NAME || row.JOB_TITLE_NAME,
    }));
  };

  const fetchCompanyPeople = () => {
    if (companyPeopleRequest.current) return companyPeopleRequest.current;
    companyPeopleRequest.current = loadOrganization()
      .then(async (rows) => {
        const companyDepartment = rows.find((row) => row.code === company);
        const roots = companyDepartment
          ? [companyDepartment]
          : getRootDepartments(rows);
        const peopleByRoot = await Promise.all(
          roots.map(fetchDepartmentPeople),
        );
        return peopleByRoot.flat();
      })
      .catch((error) => {
        companyPeopleRequest.current = null;
        throw error;
      });
    return companyPeopleRequest.current;
  };

  const loadPeople = async (lookup: PeopleQuery) => {
    Keyboard.dismiss();
    const id = ++peopleRequestId.current;
    setQuery(lookup);
    setSelected(null);
    setPeople({ status: 'loading' });
    try {
      const rows =
        'department' in lookup
          ? await fetchDepartmentPeople(lookup.department)
          : (await fetchCompanyPeople()).filter((person) =>
              person.EMP_NAME.toLowerCase().includes(lookup.name.toLowerCase()),
            );
      if (id === peopleRequestId.current) setPeople({ status: 'ready', rows });
    } catch {
      if (id === peopleRequestId.current) setPeople({ status: 'error' });
    }
  };

  const selectTab = (nextTab: Tab) => {
    if (tab === nextTab) return;
    Keyboard.dismiss();
    resetPeople();
    setPath([]);
    setTab(nextTab);
    if (nextTab === 'organization' && !organization)
      void loadOrganization().catch(() => {});
  };

  const openDepartment = (row: Department) => {
    setPath([...path, row]);
    if (
      departments.some(
        (child) => child.parentCode === row.code && child.code !== row.code,
      )
    ) {
      resetPeople();
    } else {
      setFilter('');
      void loadPeople({ department: row });
    }
  };

  const goBack = () => {
    Keyboard.dismiss();
    resetPeople();
    if (!query || !visibleDepartments.length) setPath(path.slice(0, -1));
  };

  const close = () => {
    Keyboard.dismiss();
    onCancel();
  };
  const renderStatus = (status: 'loading' | 'error', retry: () => void) => {
    if (status === 'loading') {
      return (
        <View
          style={styles.status}
          accessibilityLabel={trMsg(
            'MOBILE_000259',
            '목록을 불러오는 중입니다.',
          )}
        >
          <ActivityIndicator color='#27A7FF' />
        </View>
      );
    }
    return (
      <View style={styles.status}>
        <Text>
          {trMsg(
            'MOBILE_000516',
            '목록을 불러오지 못했습니다. 다시 시도해주세요.',
          )}
        </Text>
        <TouchableOpacity
          accessibilityRole='button'
          onPress={retry}
          style={styles.action}
        >
          <Text style={styles.link}>{trMsg('MOBILE_000243', '다시 시도')}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const title = trMsg('MOBILE_000199', '결재자를 선택하세요');
  const searchHint = trMsg('MOBILE_000396', '이름으로 검색하세요.');
  const currentPath = path
    .map(({ name: departmentName }) => departmentName)
    .join(' › ');
  const isOrganization = tab === 'organization';
  const selectedSelf =
    selected !== null &&
    selected.EMP_ID === employeeId &&
    selected.COMPANY_CODE === company;
  const searchName = () => {
    const term = name.trim();
    if (company && term) void loadPeople({ name: term });
  };

  return (
    <Modal
      visible
      animationType='slide'
      onRequestClose={isOrganization && department ? goBack : close}
    >
      <SafeAreaProvider>
        <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
          <KeyboardAvoidingView
            style={styles.screen}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <View style={styles.header}>
              <Text style={styles.title}>{title}</Text>
              <TouchableOpacity
                accessibilityRole='button'
                accessibilityLabel={trMsg('MOBILE_000564', '취소')}
                onPress={close}
                style={styles.iconButton}
              >
                <Icon name='close' color='#373747' />
              </TouchableOpacity>
            </View>
            <View style={styles.tabs}>
              {(
                [
                  ['name', trMsg('MOBILE_000669', '이름 검색')],
                  ['organization', trMsg('MOBILE_000670', '조직에서 찾기')],
                ] as const
              ).map(([value, label]) => (
                <TouchableOpacity
                  key={value}
                  accessibilityRole='tab'
                  disabled={!company}
                  accessibilityState={{ selected: tab === value }}
                  style={[styles.tab, tab === value && styles.activeTab]}
                  onPress={() => selectTab(value)}
                >
                  <Text style={tab === value ? styles.link : undefined}>
                    {label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            {company && isOrganization && department && (
              <View style={styles.organizationHeader}>
                <View style={styles.inline}>
                  <TouchableOpacity
                    accessibilityRole='button'
                    accessibilityLabel={trMsg('MOBILE_000672', '뒤로')}
                    style={styles.iconButton}
                    onPress={goBack}
                  >
                    <Icon name='chevron-left' color='#373747' />
                  </TouchableOpacity>
                  <Text style={styles.path}>{currentPath}</Text>
                </View>
                {query ? (
                  <Input
                    accessibilityLabel={searchHint}
                    placeholder={searchHint}
                    value={filter}
                    onChangeText={(value) => {
                      setFilter(value);
                      setSelected(null);
                    }}
                  />
                ) : (
                  <TouchableOpacity
                    accessibilityRole='button'
                    onPress={() => void loadPeople({ department })}
                    style={styles.action}
                  >
                    <Text style={styles.link}>
                      {trMsg('MOBILE_000671', '이 조직 인원 보기')}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
            {company && !isOrganization && (
              <View style={[styles.inline, styles.search]}>
                <Input
                  accessibilityLabel={searchHint}
                  placeholder={searchHint}
                  value={name}
                  style={styles.searchInput}
                  returnKeyType='search'
                  onSubmitEditing={searchName}
                  onChangeText={(value) => {
                    setName(value);
                    resetPeople();
                  }}
                />
                <TouchableOpacity
                  accessibilityRole='button'
                  accessibilityLabel={trMsg('MOBILE_000669', '이름 검색')}
                  disabled={!name.trim()}
                  onPress={searchName}
                  style={styles.iconButton}
                >
                  <Icon
                    name='file-search-outline'
                    color={name.trim() ? '#1679B9' : '#939DAA'}
                  />
                </TouchableOpacity>
              </View>
            )}
            {query && people?.status === 'ready' && (
              <FlatList
                key={isOrganization ? 'organization-members' : 'name-results'}
                style={styles.list}
                data={visiblePeople}
                keyExtractor={(person) =>
                  JSON.stringify([
                    person.COMPANY_CODE,
                    person.DEPT_CODE,
                    person.EMP_ID,
                  ])
                }
                keyboardShouldPersistTaps='handled'
                ListEmptyComponent={<LVNoData />}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    accessibilityRole='button'
                    accessibilityState={{ selected: selected === item }}
                    onPress={() => {
                      Keyboard.dismiss();
                      setSelected(item);
                    }}
                    style={[
                      styles.row,
                      selected === item && styles.selectedRow,
                    ]}
                  >
                    <View style={styles.personDetails}>
                      <Text style={styles.personName}>
                        {[item.EMP_NAME, item.POSITION_NAME]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                      <Text style={styles.departmentName}>
                        {item.DEPT_NAME}
                      </Text>
                    </View>
                    {selected === item && <Icon name='check' color='#1679B9' />}
                  </TouchableOpacity>
                )}
              />
            )}
            {query &&
              people &&
              people.status !== 'ready' &&
              renderStatus(people.status, () => void loadPeople(query))}
            {!query && isOrganization && organization?.status === 'ready' && (
              <FlatList
                key={department?.code ?? 'organization-root'}
                style={styles.list}
                data={visibleDepartments}
                keyExtractor={(row) => row.code}
                ListEmptyComponent={<LVNoData />}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    accessibilityRole='button'
                    style={styles.row}
                    onPress={() => openDepartment(item)}
                  >
                    <Text style={styles.personDetails}>{item.name}</Text>
                    <Icon name='chevron-right' color='#6A727B' />
                  </TouchableOpacity>
                )}
              />
            )}
            {!query &&
              isOrganization &&
              organization?.status !== 'ready' &&
              renderStatus(
                organization?.status ?? 'loading',
                () => void loadOrganization().catch(() => {}),
              )}
            <View style={styles.footer}>
              {selectedSelf && (
                <Text
                  style={styles.selectionError}
                  accessibilityLiveRegion='polite'
                >
                  {trMsg('MOBILE_000232', '나를 결재자로 추가할 수 없습니다.')}
                </Text>
              )}
              <LVButton
                title={trMsg('MOBILE_000552', '선택')}
                disabled={!selected || selectedSelf}
                onPress={() => {
                  if (selected && !selectedSelf) onSelect(selected);
                }}
              />
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
};

export default ApproverPicker;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 8,
    minHeight: 56,
  },
  title: { flex: 1, fontSize: 18, fontWeight: '700', color: '#373747' },
  iconButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabs: { flexDirection: 'row', marginHorizontal: 16, marginBottom: 12 },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    padding: 8,
    borderBottomWidth: 2,
    borderColor: '#E1E6EB',
  },
  activeTab: { borderColor: '#27A7FF', backgroundColor: '#F0F8FF' },
  link: { color: '#1679B9', fontWeight: '700' },
  inline: { flexDirection: 'row', alignItems: 'center' },
  search: { marginHorizontal: 16 },
  searchInput: { flex: 1 },
  organizationHeader: { marginHorizontal: 16, marginBottom: 8 },
  path: { flex: 1, color: '#373747', fontWeight: '600', paddingVertical: 8 },
  action: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 8,
  },
  list: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#DDE3E9',
  },
  selectedRow: { backgroundColor: '#E7F4FF' },
  personDetails: { flex: 1 },
  personName: { color: '#373747', fontSize: 16, fontWeight: '600' },
  departmentName: { color: '#6A727B', marginTop: 3 },
  status: { alignItems: 'center', padding: 24 },
  footer: { marginTop: 'auto', paddingHorizontal: 16, paddingVertical: 12 },
  selectionError: { color: '#B42318', marginBottom: 8 },
});
