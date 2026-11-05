import { trMsg, useLanguageVersion, getDateLocale } from '@/src/i18n';
import { Util } from '@/src/lib';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardTypeOptions,
  ScrollView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { FieldConfig, Option } from '../Etc/data/personnelFields';
import { CommonCodeKey, getPersonnelStaticOptions, loadPersonnelCommonCode } from '../Etc/data/personnelCommonCodes';

const toDate = (v?: string) =>
  v?.length === 8
    ? new Date(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8))
    : new Date();

const toYYYYMMDD = (d: Date) =>
  `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

const Label = ({ label, required }: { label: string; required?: boolean }) => (
  <Text style={s.label}>
    {label}
    {required && <Text style={s.required}> *</Text>}
  </Text>
);

export const InputField = ({
  label,
  value,
  required,
  placeholder,
  multiline,
  keyboardType,
  maxLength,
  onChange,
}: {
  label: string;
  value: string;
  required?: boolean;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: KeyboardTypeOptions;
  maxLength?: number;
  onChange: (v: string) => void;
}) => (
  <View style={s.field}>
    <Label label={label} required={required} />
    <TextInput
      style={[s.input, multiline && s.textarea]}
      value={value}
      placeholder={placeholder}
      placeholderTextColor='#ADB4BC'
      multiline={multiline}
      keyboardType={keyboardType}
      maxLength={maxLength}
      textAlignVertical={multiline ? 'top' : 'center'}
      onChangeText={onChange}
    />
  </View>
);

export const ComboField = ({
  label,
  value,
  commonCode,
  options,
  required,
  placeholder = trMsg('MOBILE_000532', '선택해주세요.'),
  onChange,
}: {
  label: string;
  value: string;
  commonCode?: CommonCodeKey;
  options?: Option[];
  required?: boolean;
  placeholder?: string;
  onChange: (v: string) => void;
}) => {
  useLanguageVersion();
  const [visible, setVisible] = useState(false);
  const [loadedOptions, setLoadedOptions] = useState<Option[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [optionsError, setOptionsError] = useState('');
  const hasLoaded = useRef(false);
  const requestInFlight = useRef(false);
  // options를 직접 전달하면 공통코드 설정보다 우선합니다. 빈 배열도 고정값입니다.
  const staticOptions = options ?? getPersonnelStaticOptions(commonCode);
  const currentOptions = staticOptions ?? loadedOptions;
  const selected = currentOptions.find((x) => x.HQCODE === value);

  const fetchOptions = async () => {
    if (staticOptions !== undefined || hasLoaded.current || requestInFlight.current) return;
    requestInFlight.current = true;
    setLoadingOptions(true);
    setOptionsError('');
    try {
      if (!commonCode) throw new Error(trMsg('MOBILE_000519', '현재 선택 목록을 사용할 수 없습니다.'));
      const result = await loadPersonnelCommonCode(commonCode);
      if (
        !Array.isArray(result) ||
        !result.every((item) =>
          item != null &&
          typeof item.HQCODE === 'string' &&
          typeof item.HQNAME === 'string'
        )
      ) {
        throw new Error('Invalid common code response');
      }
      setLoadedOptions(result);
      hasLoaded.current = true;
    } catch (error) {
      // 실패한 조회는 캐시하지 않아 다시 시도할 수 있습니다.
      setOptionsError(error instanceof Error && error.message
        ? error.message
        : trMsg('MOBILE_000516', '목록을 불러오지 못했습니다. 다시 시도해주세요.'));
    } finally {
      requestInFlight.current = false;
      setLoadingOptions(false);
    }
  };

  const openCombo = () => {
    setVisible(true);
    void fetchOptions();
  };
  return (
    <>
      <View style={s.field}>
        <Label label={label} required={required} />
        <TouchableOpacity style={s.select} onPress={openCombo}>
          <Text style={selected || value ? s.value : s.placeholder}>
            {selected?.HQNAME ?? (value || placeholder)}
          </Text>
          <Ionicons name='chevron-down' size={18} color='#7F8994' />
        </TouchableOpacity>
      </View>
      <Modal
        visible={visible}
        transparent
        animationType='fade'
        onRequestClose={() => setVisible(false)}
      >
        <Pressable style={s.overlay} onPress={() => setVisible(false)}>
          <Pressable style={s.modal} onPress={() => {}}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>{trMsg('MOBILE_000656', '{value1} 선택', { value1: label })}</Text>
              <TouchableOpacity onPress={() => setVisible(false)}>
                <Ionicons name='close' size={23} color='#555F68' />
              </TouchableOpacity>
            </View>
            {staticOptions === undefined && loadingOptions ? (
              <View style={s.optionsStatus}>
                <ActivityIndicator size='small' color='#3978B5' />
                <Text>{trMsg('MOBILE_000259', '목록을 불러오는 중입니다.')}</Text>
              </View>
            ) : staticOptions === undefined && optionsError ? (
              <View style={s.optionsStatus}>
                <Text>{optionsError}</Text>
                <TouchableOpacity onPress={() => void fetchOptions()}>
                  <Text style={s.selected}>{trMsg('MOBILE_000243', '다시 시도')}</Text>
                </TouchableOpacity>
              </View>
            ) : currentOptions.length === 0 ? (
              <View style={s.optionsStatus}>
                <Text>{trMsg('MOBILE_000322', '선택할 항목이 없습니다.')}</Text>
              </View>
            ) : (
              <ScrollView style={s.optionsList} keyboardShouldPersistTaps='handled'>
                {currentOptions.map((x) => (
                  <TouchableOpacity
                    key={x.HQCODE}
                    style={s.option}
                    onPress={() => {
                      onChange(x.HQCODE);
                      setVisible(false);
                    }}
                  >
                    <Text style={[s.optionText, x.HQCODE === value && s.selected]}>
                      {x.HQNAME}
                    </Text>
                    {x.HQCODE === value && (
                      <Ionicons name='checkmark' size={19} color='#3978B5' />
                    )}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
};

export const DateField = ({
  label,
  value,
  required,
  onChange,
}: {
  label: string;
  value: string;
  required?: boolean;
  onChange: (v: string) => void;
}) => {
  useLanguageVersion();
  const [show, setShow] = useState(false);
  const [date, setDate] = useState(toDate(value));
  return (
    <View style={s.field}>
      <Label label={label} required={required} />
      <TouchableOpacity
        style={s.select}
        onPress={() => {
          setDate(toDate(value));
          setShow(true);
        }}
      >
        <Text style={value ? s.value : s.placeholder}>
          {Util.convertDateTime(value) || trMsg('MOBILE_000233', '날짜를 선택해주세요.')}
        </Text>
        <Ionicons name='calendar-outline' size={18} color='#657687' />
      </TouchableOpacity>
      {show && (
        <DateTimePicker
          locale={getDateLocale()}
          value={date}
          mode='date'
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={(e, d) => {
            if (Platform.OS === 'android') setShow(false);
            if (!d) return;
            setDate(d);
            if (e.type === 'set' || Platform.OS === 'ios') {
              onChange(toYYYYMMDD(d));
              if (Platform.OS === 'ios') setShow(false);
            }
          }}
        />
      )}
    </View>
  );
};

export const FileField = ({
  label,
  fileName,
  required,
  onChange,
}: {
  label: string;
  fileName?: string;
  required?: boolean;
  onChange: (v: string) => void;
}) => {
  useLanguageVersion();
  return (
  <View style={s.field}>
    <Label label={label} required={required} />
    <TouchableOpacity
      style={s.fileButton}
      onPress={() => onChange('sample-file.pdf')}
    >
      <MaterialCommunityIcons name='paperclip' size={18} color='#496F94' />
      <Text style={fileName ? s.fileName : s.filePlaceholder} numberOfLines={1}>
        {fileName || trMsg('MOBILE_000470', '파일을 등록해주세요.')}
      </Text>
      <Text style={s.fileSelect}>{trMsg('MOBILE_000574', '등록')}</Text>
    </TouchableOpacity>
    {!!fileName && (
      <TouchableOpacity style={s.removeFile} onPress={() => onChange('')}>
        <Ionicons name='close-circle-outline' size={15} color='#D15B5B' />
        <Text style={s.removeText}>{trMsg('MOBILE_000455', '첨부파일 삭제')}</Text>
      </TouchableOpacity>
    )}
  </View>
);
};

export const PersonnelField = ({
  field,
  value,
  onChange,
}: {
  field: FieldConfig;
  value: string;
  onChange: (v: string) => void;
}) => {
  if (field.type === 'combo')
    return (
      <ComboField
        label={field.label}
        value={value}
        commonCode={field.commonCode}
        options={field.options}
        required={field.required}
        placeholder={field.placeholder}
        onChange={onChange}
      />
    );
  if (field.type === 'date')
    return (
      <DateField
        label={field.label}
        value={value}
        required={field.required}
        onChange={onChange}
      />
    );
  if (field.type === 'file')
    return (
      <FileField
        label={field.label}
        fileName={value}
        required={field.required}
        onChange={onChange}
      />
    );
  return (
    <InputField
      label={field.label}
      value={value}
      required={field.required}
      placeholder={field.placeholder}
      multiline={field.type === 'textarea'}
      onChange={onChange}
    />
  );
};

const s = StyleSheet.create({
  field: { marginTop: 14 },
  label: { marginBottom: 7, fontSize: 12, fontWeight: '600', color: '#626D78' },
  required: { color: '#E25353' },
  input: {
    minHeight: 44,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: '#D8DDE3',
    borderRadius: 8,
    backgroundColor: '#FFF',
    fontSize: 14,
    color: '#292E34',
  },
  textarea: { height: 80, paddingTop: 12 },
  select: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: '#D8DDE3',
    borderRadius: 8,
    backgroundColor: '#FFF',
  },
  value: { flex: 1, fontSize: 14, color: '#292E34' },
  placeholder: { flex: 1, fontSize: 14, color: '#ADB4BC' },
  fileButton: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: '#CAD6E0',
    borderRadius: 8,
    backgroundColor: '#F7FAFC',
  },
  fileName: { flex: 1, marginLeft: 8, fontSize: 13, color: '#333B43' },
  filePlaceholder: { flex: 1, marginLeft: 8, fontSize: 13, color: '#ADB4BC' },
  fileSelect: { fontSize: 12, fontWeight: '700', color: '#3978B5' },
  removeFile: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  removeText: { marginLeft: 3, fontSize: 11, color: '#D15B5B' },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,.35)',
  },
  modal: {
    maxHeight: '70%',
    paddingHorizontal: 20,
    paddingBottom: 30,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    backgroundColor: '#FFF',
  },
  modalHeader: {
    height: 55,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: { fontSize: 17, fontWeight: '700', color: '#292E34' },
  optionsList: { flexShrink: 1 },
  optionsStatus: { paddingVertical: 24, alignItems: 'center', gap: 12 },
  option: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E7EAED',
  },
  optionText: { fontSize: 14, color: '#454D55' },
  selected: { fontWeight: '700', color: '#3978B5' },
});
