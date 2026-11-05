import { trMsg, useLanguageVersion } from '@/src/i18n';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { FieldConfig } from '../Etc/data/personnelFields';
import { PersonnelField } from './PersonnelForm';

type Props = {
  title: string;
  data: any[];
  fields: FieldConfig[];
  isOpen: boolean;
  onToggle: () => void;
  onAdd: () => void;
  onChange: (i: number, k: string, v: string) => void;
  onDelete: (id: number) => void;
};

export default function RecordSection({
  title,
  data,
  fields,
  isOpen,
  onToggle,
  onAdd,
  onChange,
  onDelete,
}: Props) {
  useLanguageVersion();
  return (
    <View style={s.section}>
      <TouchableOpacity style={s.header} onPress={onToggle}>
        <View style={s.titleArea}>
          <Text style={s.title}>{title}</Text>
          <Text style={s.count}>{data.length}{trMsg('MOBILE_000565', '건')}</Text>
        </View>
        <Ionicons
          name={isOpen ? 'chevron-up' : 'chevron-down'}
          size={20}
          color='#7F8994'
        />
      </TouchableOpacity>
      {isOpen && (
        <View style={s.content}>
          <TouchableOpacity style={s.add} onPress={onAdd}>
            <Ionicons name='add' size={17} color='#3978B5' />
            <Text style={s.addText}>{trMsg('MOBILE_000657', '{value1} 추가', { value1: title })}</Text>
          </TouchableOpacity>
          {data.length === 0 ? (
            <View style={s.empty}>
              <Text style={s.emptyText}>{trMsg('MOBILE_000250', '등록된 정보가 없습니다.')}</Text>
            </View>
          ) : (
            data.map((item, index) => (
              <View key={item.id} style={s.card}>
                <Text style={s.cardTitle}>
                  {title} {index + 1}
                </Text>
                {fields.map((f) => (
                  <PersonnelField
                    key={String(f.key)}
                    field={f}
                    value={String(item[f.key] ?? '')}
                    onChange={(v) => onChange(index, String(f.key), v)}
                  />
                ))}
                <TouchableOpacity
                  style={s.del}
                  onPress={() => onDelete(item.id)}
                >
                  <Ionicons name='trash-outline' size={15} color='#D15B5B' />
                  <Text style={s.delText}>{trMsg('MOBILE_000557', '삭제')}</Text>
                </TouchableOpacity>
              </View>
            ))
          )}
        </View>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  section: {
    marginTop: 10,
    borderRadius: 12,
    backgroundColor: '#FFF',
    overflow: 'hidden',
  },
  header: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
  titleArea: { flexDirection: 'row', alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '700', color: '#292E34' },
  count: { marginLeft: 8, fontSize: 13, color: '#3978B5' },
  content: {
    paddingHorizontal: 18,
    paddingBottom: 18,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2E6EA',
  },
  add: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 7,
    backgroundColor: '#EEF5FB',
  },
  addText: { marginLeft: 3, fontSize: 12, fontWeight: '600', color: '#3978B5' },
  card: {
    marginTop: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E1E5E9',
    borderRadius: 10,
    backgroundColor: '#FAFBFC',
  },
  cardTitle: {
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E4E8EC',
    fontSize: 14,
    fontWeight: '700',
    color: '#30363C',
  },
  del: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 15,
  },
  delText: { marginLeft: 4, fontSize: 12, color: '#D15B5B' },
  empty: { height: 100, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: 13, color: '#9AA2AB' },
});
