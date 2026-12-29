import { Icon, Text } from '@/src/components';
import { trMsg, useLanguageVersion } from '@/src/i18n';
import React from 'react';
import { StyleSheet, View } from 'react-native';

interface AccessRecord {
  date: string;
  time: string;
  centerName: string;
}

interface TodayAccessRecordProps {
  entry?: AccessRecord;
  exit?: AccessRecord;
  distinguishAttendance?: boolean;
}

const TodayAccessRecord = ({
  entry,
  exit,
  distinguishAttendance = false,
}: TodayAccessRecordProps) => {
  useLanguageVersion();

  const columns = [
    {
      key: 'entry',
      label: distinguishAttendance
        ? trMsg('MOBILE_000649', '출근')
        : trMsg('MOBILE_000677', '진입'),
      color: '#48A868',
      record: entry,
    },
    {
      key: 'exit',
      label: distinguishAttendance
        ? trMsg('MOBILE_000650', '퇴근')
        : trMsg('MOBILE_000678', '진출'),
      color: '#4169E1',
      record: exit,
    },
  ];

  return (
    <View style={styles.card}>
      <View style={styles.columns}>
        {columns.map(({ key, label, color, record }, index) => (
          <View
            key={key}
            style={[
              styles.column,
              index === 0 ? styles.entryColumn : styles.exitColumn,
            ]}
          >
            <View style={styles.labelRow}>
              <View
                style={[
                  styles.dot,
                  record
                    ? { backgroundColor: color, borderColor: color }
                    : styles.pendingDot,
                ]}
              />
              <Text style={styles.label}>{label}</Text>
            </View>

            {record ? (
              <View style={styles.record}>
                <Text style={styles.time}>{record.time}</Text>
                {/* <Text style={styles.date}>{record.date}</Text> */}
                <Text style={styles.centerName} numberOfLines={1}>
                  {record.centerName}
                </Text>
              </View>
            ) : (
              <View style={styles.pending}>
                <Icon name='clock-outline' size={14} color='#D38A3B' />
                <Text style={styles.pendingText}>
                  {trMsg('MOBILE_000679', '기록 전')}
                </Text>
              </View>
            )}
          </View>
        ))}
      </View>
    </View>
  );
};

export default TodayAccessRecord;

const styles = StyleSheet.create({
  card: {
    width: '100%',
    marginTop: 16,
    padding: 18,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#EEF0F3',
  },
  columns: {
    flexDirection: 'row',
  },
  column: {
    flex: 1,
    minWidth: 0,
    minHeight: 76,
  },
  entryColumn: {
    paddingRight: 14,
    borderRightWidth: 1,
    borderRightColor: '#EEF0F3',
  },
  exitColumn: {
    paddingLeft: 14,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 5,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    borderWidth: 1,
  },
  pendingDot: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E5A156',
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475467',
  },
  record: {
    gap: 3,
  },
  time: {
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '700',
    color: '#101828',
    fontVariant: ['tabular-nums'],
  },
  date: {
    fontSize: 11,
    lineHeight: 14,
    color: '#98A2B3',
    fontVariant: ['tabular-nums'],
  },
  centerName: {
    fontSize: 12,
    color: '#667085',
  },
  pending: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: '#FFFAEE',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#F4CB87',
    borderRadius: 8,
  },
  pendingText: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#D38A3B',
  },
});
