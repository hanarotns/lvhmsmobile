import { trMsg, useLanguageVersion } from '@/src/i18n';
import React, { useEffect, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { useEmpStore } from '@/src/stores/empStore';
import { useLoginStore } from '@/src/stores/loginStore';
import { useSessionStore } from '@/src/stores/sessionStore';

import {
  Divider,
  Icon,
  LVLoadingIndicator,
  LVMovingDateOfArrow,
  LVNoData,
  LVStyles,
  RefreshControl,
  ScrollView,
  Text,
} from '@/src/components';
import { Util } from '@/src/lib';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import dayjs from 'dayjs';
import 'dayjs/locale/ko';
import * as Action from './Action';

const ACC010201 = () => {
  useLanguageVersion();
  const isFocused = useIsFocused();
  const movingScreen = useNavigation();
  const loginInfo = useLoginStore((state) => state.loginInfo);
  const setLoginInfo = useLoginStore((state) => state.setLoginInfo);
  const sessionInfo = useSessionStore((state) => state.sessionInfo);
  const setSessionInfo = useSessionStore((state) => state.setSessionInfo);
  const empInfo = useEmpStore((state) => state.empInfo);
  const setEmpInfo = useEmpStore((state) => state.setEmpInfo);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedDate, setSelectedDate] = useState(
    dayjs(new Date()).add(-1, 'month'),
  );
  const [salary, setSalary] = useState({});

  useEffect(() => {
    if (isFocused) {
      mount();
    }
  }, [isFocused, selectedDate]);

  const mount = async () => {
    setLoading(true);
    const payload = {
      SALARY_GUBUN: 'A', // A(급여)으로 값고정 (나머지 미사용)
      YEAR_MONTH: selectedDate.format('YYYYMM'),
    };
    const res = await Action.getDetailM(payload);
    setSalary(res);
    setLoading(false);
  };

  const handleRefresh = () => {
    setRefreshing(true);
    setTimeout(() => {
      mount();
      setRefreshing(false);
    }, 1000);
  };

  const SubTitle = ({ label, value, fontColor }) => (
    <View style={styles.subTitleView}>
      <Text style={styles.subTitleLabelText}>{label}</Text>
      <Text
        style={{
          ...styles.subTitleValueText,
          color: fontColor,
        }}
      >
        {value ? value + trMsg('MOBILE_000118', '원') : ''}
      </Text>
    </View>
  );

  const SalaryAccordion = (props: any) => {
    const { title, totalValue, primaryColor, salary, data1, data2 } = props;
    const [isOpen, setIsOpen] = useState(false);
    return (
      <View style={styles.salaryAccordion}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setIsOpen((prev) => !prev)}
          style={styles.salaryAccordionTouch}
        >
          <SubTitle
            label={title}
            value={Util.formatNumber(totalValue)}
            fontColor={primaryColor || '#373747'}
          />
          <Icon name={isOpen ? 'chevron-up' : 'chevron-down'} color='#666' />
        </TouchableOpacity>

        {isOpen && (
          <View style={styles.salaryAccordionInside}>
            {data1?.map((e) => {
              if (salary?.[e?.value]) {
                return (
                  <FormOfContents
                    key={e.value}
                    label={e.label}
                    value={salary?.[e?.value]}
                    unit={e?.unit}
                    hideYn={e?.hideYn}
                  />
                );
              }
            })}
            {data2 ? (
              <>
                <Divider
                  style={{ marginVertical: 8, backgroundColor: 'lightgray' }}
                />
                {data2?.map((e: object) => {
                  if (salary?.[e?.value]) {
                    return (
                      <FormOfContents
                        key={e?.value}
                        label={e?.label}
                        value={salary?.[e?.value]}
                        unit={e?.unit}
                        subContent={e?.subContent}
                      />
                    );
                  }
                })}
              </>
            ) : (
              <></>
            )}
          </View>
        )}
      </View>
    );
  };

  const sal1 = [
    {
      label: trMsg('MOBILE_000225', '기본급'),
      value: 'BASIC_SAL',
    },
    {
      label: trMsg('MOBILE_000451', '직급수당'),
      value: 'POSITION_ALLOWANCE',
      hideYn: 'Y',
    },
    {
      label: trMsg('MOBILE_000441', '지게차수당'),
      value: 'FORKLIFT_ALLOWANCE',
      hideYn: 'Y',
    },
    {
      label: trMsg('MOBILE_000112', '연장근로수당'),
      value: 'TRANSPORTATION',
    },
    {
      label: trMsg('MOBILE_000155', '휴일근로(특근)수당'),
      value: 'OT_HO_SAL',
    },
    {
      label: trMsg('MOBILE_000110', '야간근로수당'),
      value: 'OT_NW_SAL',
    },
    {
      label: trMsg('MOBILE_000229', '기타수당'),
      value: 'OTHER_SAL',
    },
    {
      label: trMsg('MOBILE_000343', '식대보조금'),
      value: 'MESS_ALLOWANCE',
    },
  ];

  const sal2 = [
    {
      label: trMsg('MOBILE_000328', '소득세'),
      value: 'INCOME_TAX',
    },
    {
      label: trMsg('MOBILE_000444', '지방소득세'),
      value: 'RESIDENCE_TAX',
    },
    {
      label: trMsg('MOBILE_000329', '소득세연말정산'),
      value: 'REFUND_INCOME_TAX',
    },
    {
      label: trMsg('MOBILE_000445', '지방소득세연말정산'),
      value: 'REFUND_REGIONINCOME_TAX',
    },
  ];

  const sal3 = [
    {
      label: trMsg('MOBILE_000211', '국민연금'),
      value: 'NATIONAL_PENSION',
    },
    {
      label: trMsg('MOBILE_000191', '건강보험'),
      value: 'HEALTH_INSURANCE',
    },
    {
      label: trMsg('MOBILE_000384', '요양보험'),
      value: 'RECUPERATION_INSURANCE',
    },
    {
      label: trMsg('MOBILE_000205', '고용보험'),
      value: 'UNEMPLOYMENT_INSURANCE',
    },
    {
      label: trMsg('MOBILE_000107', '식대공제'),
      value: 'MEALS_DEDUCTION',
    },
    {
      label: trMsg('MOBILE_000088', '기타공제'),
      value: 'OTHER_DEDUCTION',
    },
    {
      label: trMsg('MOBILE_000192', '건강보험정산'),
      value: 'HEALTH_INSURANCE_ACC',
    },
    {
      label: trMsg('MOBILE_000385', '요양보험정산'),
      value: 'RECUPERATION_INSURANCE_ACC',
    },
    {
      label: trMsg('MOBILE_000218', '근태공제'),
      value: 'LATE_EARLY_LEAVE_AMT',
    },
  ];

  const etc1 = [
    {
      label: trMsg('MOBILE_000465', '통상시급'),
      value: 'HOURLY_PAY',
      unit: trMsg('MOBILE_000118', '원'),
    },
    {
      label: trMsg('MOBILE_000361', '연장근로시간'),
      value: 'OT_HOURS',
      unit: trMsg('MOBILE_000554', '시간'),
    },
    {
      label: trMsg('MOBILE_000354', '야간근로시간'),
      value: 'OT_NW_HOURS',
      unit: trMsg('MOBILE_000554', '시간'),
    },
    {
      label: trMsg('MOBILE_000498', '휴일근로(특근)시간'),
      value: 'OT_HO_HOURS',
      unit: trMsg('MOBILE_000554', '시간'),
    },
  ];

  const etc2 = [
    {
      label: trMsg('MOBILE_000112', '연장근로수당'),
      value: 'TRANSPORTATION',
      subContent: [
        trMsg('MOBILE_000515', '{value1} 원 X {value2} 시간 X 1.5 배', {
          value1: Util.formatNumber(salary?.HOURLY_PAY),
          value2: salary?.OT_HOURS,
        }),
      ],
    },
    {
      label: trMsg('MOBILE_000110', '야간근로수당'),
      value: 'OT_NW_SAL',
      subContent: [
        trMsg('MOBILE_000520', '{value1} 원 X {value2} 시간 X 0.5 배', {
          value1: Util.formatNumber(salary?.HOURLY_PAY),
          value2: salary?.OT_NW_HOURS,
        }),
      ],
    },
    {
      label: trMsg('MOBILE_000155', '휴일근로(특근)수당'),
      value: 'OT_HO_SAL',
      subContent: [
        trMsg('MOBILE_000515', '{value1} 원 X {value2} 시간 X 1.5 배', {
          value1: Util.formatNumber(salary?.HOURLY_PAY),
          value2: salary?.OT_HO_HOURS1,
        }),
        trMsg('MOBILE_000521', '{value1} 원 X {value2} 시간 X 2.0 배', {
          value1: Util.formatNumber(salary?.HOURLY_PAY),
          value2: salary?.OT_HO_HOURS2,
        }),
      ],
    },
    {
      label: trMsg('MOBILE_000107', '식대공제'),
      value: 'MEALS_DEDUCTION',
    },
    {
      label: trMsg('MOBILE_000088', '기타공제'),
      value: 'OTHER_DEDUCTION',
    },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: '#FFF' }}>
      <View style={{ paddingVertical: 16 }}>
        <LVMovingDateOfArrow
          selectedDate={selectedDate}
          setSelectedDate={setSelectedDate}
          gap='month'
          content={
            trMsg('MOBILE_000072', '{value1}년 {value2}월', {
              value1: selectedDate.format('YYYY'),
              value2: selectedDate.format('MM'),
            }) || '-'
          }
        />
      </View>
      <View style={styles.summaryView}>
        <View style={LVStyles.row}>
          <Text style={styles.text}>{trMsg('MOBILE_000484', '회사')}</Text>
          <Text style={styles.text}>
            {!Util.isEmpty(salary) ? salary?.COMPANY_CODE_NAME : '-'}
          </Text>
        </View>
        <View style={[LVStyles.row, { marginTop: 8 }]}>
          <Text style={styles.text}>{trMsg('MOBILE_000102', '성명')}</Text>
          <Text style={styles.text}>
            {!Util.isEmpty(salary) ? salary?.EMP_NAME : '-'}
          </Text>
        </View>
        {/* @@ 임의로 10일로 데이터 고정 */}
        <View style={[LVStyles.row, { marginTop: 8 }]}>
          <Text style={styles.text}>
            {trMsg('MOBILE_000220', '급여지급(예정)일')}
          </Text>
          <Text style={styles.text}>
            {!Util.isEmpty(salary)
              ? `${Util.convertDateTime(salary?.SALARY_PAYDAY)}`
              : '-'}
          </Text>
        </View>
        <View style={[LVStyles.row, { marginTop: 8 }]}>
          <Text style={styles.text}>
            {trMsg('MOBILE_000443', '지급합계액')}
          </Text>
          <Text style={[styles.text]}>
            {!Util.isEmpty(salary) ? Util.formatNumber(salary?.TOTAL_SAL) : '-'}
          </Text>
        </View>
        <View style={[LVStyles.row, { marginTop: 8 }]}>
          <Text style={styles.text}>
            {trMsg('MOBILE_000210', '공제합계액')}
          </Text>
          <Text style={[styles.text]}>
            {!Util.isEmpty(salary)
              ? Util.formatNumber(salary?.TOTAL_TAX + salary?.TOTAL_DEDUCTION)
              : '-'}
          </Text>
        </View>
        <View style={[LVStyles.row, { marginTop: 8 }]}>
          <Text style={styles.text}>
            {trMsg('MOBILE_000454', '차인지급액')}
          </Text>
          <Text style={[styles.text]}>
            {!Util.isEmpty(salary) ? Util.formatNumber(salary?.SALARY) : '-'}
          </Text>
        </View>
      </View>
      <View style={styles.detailView}>
        {!Util.isEmpty(salary) && (
          <ScrollView
            style={{ paddingHorizontal: 12 }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
              />
            }
          >
            <SalaryAccordion
              title={trMsg('MOBILE_000442', '지급 내역')}
              totalValue={salary?.TOTAL_SAL}
              salary={salary}
              data1={sal1}
            />
            <SalaryAccordion
              title={trMsg('MOBILE_000209', '공제 내역')} // @@ 공제 총액 + 세액 총액 합치기
              totalValue={salary?.TOTAL_TAX + salary?.TOTAL_DEDUCTION}
              salary={salary}
              data1={sal3}
              data2={sal2}
            />
            {salary?.DISPLAY_YN === 'Y' && (
              <SalaryAccordion
                title={trMsg('MOBILE_000203', '계산 내역')}
                totalValue={''}
                salary={salary}
                data1={etc1}
                data2={etc2}
              />
            )}
          </ScrollView>
        )}
        {Util.isEmpty(salary) && <LVNoData />}
      </View>
      {loading && <LVLoadingIndicator />}
    </View>
  );
};
export default ACC010201;

const FormOfContents = (props: any) => {
  useLanguageVersion();
  const { label, value, unit, subContent, hideYn } = props;
  if (hideYn === 'Y' && (Util.isEmpty(value) || value == 0)) {
    return <></>;
  } else {
    return (
      <View style={{ paddingVertical: 8 }}>
        <View style={[LVStyles.row]}>
          <Text style={styles.labelText}>{label}</Text>
          <Text style={styles.valueText}>
            {Util.formatNumber(value)}
            {unit || trMsg('MOBILE_000118', `원`)}
          </Text>
        </View>
        {subContent?.map((e) => (
          <View style={[LVStyles.row, { paddingLeft: 16, paddingTop: 8 }]}>
            <Text style={styles.subContentText}>{e}</Text>
          </View>
        ))}
      </View>
    );
  }
};

const styles = StyleSheet.create({
  text: {
    color: '#FFF',
    fontWeight: '600',
    fontSize: 16,
  },
  subTitleView: {
    ...LVStyles.row,
    marginLeft: 8,
    marginVertical: 8,
    paddingRight: 8,
    flex: 1,
  },
  subTitleLabelText: {
    fontWeight: '600',
    fontSize: 16,
  },
  subTitleValueText: {
    marginLeft: 16,
    fontWeight: '800',
    fontSize: 16,
    color: '#373747',
  },
  salaryAccordion: {
    backgroundColor: '#FFF',
    marginVertical: 8,
    borderRadius: 8,
    overflow: 'hidden',
  },
  salaryAccordionTouch: {
    padding: 8,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  salaryAccordionInside: {
    padding: 12,
    paddingHorizontal: 24,
    borderTopWidth: 1,
    borderTopColor: '#F0F0F0',
  },
  labelText: {
    color: '#6A727B',
    fontWeight: '600',
  },
  valueText: {
    fontWeight: '600',
  },
  detailView: {
    flex: 1,
    borderBottomWidth: 1,
    borderTopWidth: 1,
    backgroundColor: '#6A727B17',
    borderColor: '#D5DCE5',
  },
  subContentText: {
    color: '#7A828B',
    fontWeight: '500',
  },
  summaryView: {
    borderRadius: 8,
    backgroundColor: '#6A727B',
    paddingHorizontal: 16,
    paddingVertical: 16,
    marginHorizontal: 16,
    marginBottom: 16,
  },
});
