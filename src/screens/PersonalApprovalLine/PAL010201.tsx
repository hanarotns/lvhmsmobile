import { trMsg, useLanguageVersion } from '@/src/i18n';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { useEmpStore } from '@/src/stores/empStore';

import {
  Icon,
  LVButton,
  LVConfirmIndicator,
  LVLoadingIndicator,
  LVSelectBox,
  LVStyles,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  Text,
} from '@/src/components';
import { Util } from '@/src/lib';
import { useNavigation } from '@react-navigation/native';
import { Input } from '@ui-kitten/components';
import 'dayjs/locale/ko';
import * as COMAction from '../Common/Action'; // API통신 (공통)
import * as Action from './Action';
import ApproverPicker, { type Approver } from './ApproverPicker';

type ApprovalRole = { HQCODE: string; HQNAME: string };
type ApprovalLineMember = Approver & {
  rowKey: number;
  H_COMPANY_CODE: string;
  AP_DEPT_CODE: string;
  AP_DEPT_NAME: string;
  AP_EMP_ID: string;
  AP_EMP_NAME: string;
  AP_TYPE: string;
};

const PAL010201 = () => {
  useLanguageVersion();
  const movingScreen = useNavigation();
  const empInfo = useEmpStore((state) => state.empInfo);

  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [approvalLine, setApprovalLine] = useState({ AP_NAME: '' });
  const [approvalLineDt, setApprovalLineDt] = useState<ApprovalLineMember[]>([]);
  const [apprRoleList, setApprRoleList] = useState<ApprovalRole[]>([]);
  const [isVisibleApprovalModal, setIsVisibleApprovalModal] = useState(false);
  const nextRowKey = useRef(0);

  useEffect(() => {
    mount();
  }, []);

  const mount = async () => {
    setLoading(true);
    // 결재 역할 조회
    const resOfApprRole = await COMAction.getCode('code', 'PC0001', {
      GCODE: 'AP_TYPE',
    });
    const res = resOfApprRole?.filter((e: ApprovalRole) => ['AP', 'RE'].includes(e.HQCODE));
    setApprRoleList(res ?? []);
    setLoading(false);
  };

  /**
   * 비즈니스 로직 확인용
   */
  const checkLogic = async () => {
    if (Util.isEmpty(approvalLine.AP_NAME)) {
      Util.toastMsg(trMsg('MOBILE_000196', '결재선 이름을 입력하세요'), 'info');
      return false;
    }
    if (Util.isEmpty(approvalLineDt)) {
      Util.toastMsg(trMsg('MOBILE_000200', '결재자를 지정하세요'), 'info');
      return false;
    }
    return true;
  };

  const handleSave = async () => {
    const isCheck = await checkLogic();
    if (!isCheck) {
      return;
    }
    const approvalLineDtAdd = approvalLineDt.map(({ rowKey, ...member }, i) => ({
      ...member,
      LINE_NO: i + 1,
    }));
    setLoading(true);
    const result = await Action.saveMobile(
      { ...approvalLine, ...empInfo },
      approvalLineDtAdd,
    );
    setLoading(false);
    if (result.TYPE === 1) {
      setConfirming(true);
      setTimeout(() => {
        setConfirming(false);
        movingScreen.goBack();
      }, 1200);
    }
  };

  const handleChangeApprovalType = (index: number, apType: string) => {
    setApprovalLineDt((prev) =>
      prev.map((item, i) =>
        i === index ? { ...item, AP_TYPE: apType } : item,
      ),
    );
  };

  const handleDeleteApprovalLine = (index: number) => {
    setApprovalLineDt((prev) => prev.filter((_, i) => i !== index));
  };

  const handleRefresh = () => {
    setRefreshing(true);
    setTimeout(() => {
      mount();
      setRefreshing(false);
    }, 1000);
  };

  const handleSelectApprover = (person: Approver) => {
    const rowKey = nextRowKey.current++;
    setApprovalLineDt((prev) => [
      ...prev,
      {
        ...person,
        rowKey,
        H_COMPANY_CODE: empInfo?.COMPANY_CODE,
        AP_DEPT_CODE: person.DEPT_CODE,
        AP_DEPT_NAME: person.DEPT_NAME,
        AP_EMP_ID: person.EMP_ID,
        AP_EMP_NAME: person.EMP_NAME,
        AP_TYPE: person.AP_TYPE || 'AP',
      },
    ]);
    setIsVisibleApprovalModal(false);
  };

  return (
    <SafeAreaView edges={['bottom']} style={LVStyles.safeAreaView}>
      <View style={{ flex: 1 }}>
        <View style={{ padding: 16 }}>
          <Text style={styles.approvalLineLabel}>{trMsg('MOBILE_000550', '결재선')}</Text>
          <Input
            placeholder={trMsg('MOBILE_000197', '결재선 이름을 입력하세요.')}
            placeholderTextColor='#939DAA'
            value={approvalLine.AP_NAME}
            onChangeText={(value) => {
              setApprovalLine({
                ...approvalLine,
                AP_NAME: value,
              });
            }}
            size='large'
            style={{ backgroundColor: '#FFF', marginTop: 8 }}
            textStyle={{ color: '#373747', fontSize: 14 }}
          />
        </View>
        <ScrollView
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
          }
        >
          {/* Detail */}
          <View style={{ padding: 16 }}>
            <View style={[LVStyles.row, { paddingRight: 16 }]}>
              <Text style={styles.approvalLineLabel}>{trMsg('MOBILE_000198', '결재자 지정')}</Text>
              <TouchableOpacity
                accessibilityRole='button'
                accessibilityLabel={trMsg('MOBILE_000198', '결재자 지정')}
                onPress={() => {
                  setIsVisibleApprovalModal(true);
                }}
              >
                <Icon name='account-plus' color='#373747' />
              </TouchableOpacity>
            </View>
            <View style={{ padding: 8, flex: 1 }}>
              {approvalLineDt.map((e, i) => (
                <PersonalForm
                  key={e.rowKey}
                  elem={{ ...e, index: i + 1 }}
                  apprRoleList={apprRoleList}
                  onSelect={(value: string) => handleChangeApprovalType(i, value)}
                  onDelete={() => handleDeleteApprovalLine(i)}
                />
              ))}
            </View>
          </View>
        </ScrollView>
        <View style={LVStyles.bottomButtonView}>
          <LVButton
            title={trMsg('MOBILE_000568', '저장')}
            onPress={handleSave}
            buttonStyle={LVStyles.defaultButton}
          />
        </View>
      </View>
      {isVisibleApprovalModal && (
        <ApproverPicker
          onCancel={() => setIsVisibleApprovalModal(false)}
          onSelect={handleSelectApprover}
        />
      )}
      {loading && <LVLoadingIndicator />}
      {confirming && <LVConfirmIndicator />}
    </SafeAreaView>
  );
};
export default PAL010201;

const PersonalForm = (props: any) => {
  const { elem, apprRoleList, onSelect, onDelete } = props;
  return (
    <View style={styles.personalFormView}>
      <Text style={styles.indexText}>{elem?.index}</Text>
      <View style={{ flex: 0.5 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={styles.empNameText}>{elem?.EMP_NAME}</Text>
          <Text style={styles.empPositionText}>{elem?.POSITION_NAME}</Text>
        </View>
        <View style={{ flexDirection: 'row', marginTop: 8 }}>
          <Text style={{ color: '#6A727B' }}>{elem?.DEPT_NAME}</Text>
        </View>
      </View>
      <View style={styles.personalFormSubView}>
        <View style={{ flex: 1, width: '100%', justifyContent: 'center' }}>
          <LVSelectBox
            value={elem.AP_TYPE}
            onChange={(value: string) => {
              onSelect(value);
            }}
            data={apprRoleList}
            displayField={'HQNAME'}
            valueField={'HQCODE'}
          />
        </View>
      </View>
      <TouchableOpacity onPress={onDelete} style={styles.closeButton}>
        <Icon name='close' color='gray' />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  approvalLineLabel: {
    color: '#6A727B',
    fontWeight: '600',
  },
  personalFormView: {
    display: 'flex',
    flexDirection: 'row',
    padding: 8,
    paddingHorizontal: 16,
    alignItems: 'center',
    minHeight: 64,
    borderRadius: 8,
    marginBottom: 8,
    backgroundColor: '#F0F2F6',
    flex: 1,
  },
  indexText: {
    flex: 0.1,
    fontSize: 16,
    color: '#6A727B',
  },
  empNameText: {
    fontWeight: '600',
    fontSize: 16,
  },
  empPositionText: {
    fontWeight: '600',
    marginLeft: 4,
  },
  personalFormSubView: {
    display: 'flex',
    flexDirection: 'row',
    flex: 0.4,
  },
  closeButton: {
    marginLeft: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
