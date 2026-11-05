import { trMsg, useLanguageVersion } from '@/src/i18n';
import Text from '@/src/components/CustomText';
import { Divider } from '@ui-kitten/components';
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import termContent from './termContent';

const TermsPiece = ({
  category,
  onConfirm,
  english = false,
  title = '',
  confirmLabel = trMsg('MOBILE_000549', '확인'),
}) => {
  useLanguageVersion();
  const engMode = english ? 'Y' : 'N';
  return (
    <View
      style={{
        width: '100%',
        height: '100%',
        justifyContent: 'center',
        alignItems: 'center',
        paddingTop: 48,
        paddingBottom: 40,
        paddingHorizontal: 24,
      }}
    >
      <View style={{ height: 16 }} />
      <View
        style={{
          height: '100%',
          width: '100%',
          borderColor: '#CDD3D8',
          borderWidth: 1,
          borderRadius: 8,
        }}
      >
        <ScrollView
          style={{
            flex: 1,
            marginTop: 24,
            marginHorizontal: 16,
          }}
        >
          <Text
            style={{
              fontSize: 20,
              fontWeight: '800',
            }}
          >
            {category === 'UT' && <Text>{title || trMsg('MOBILE_000123', '이용약관')}</Text>}
            {category === 'PT' && <Text>{title || trMsg('MOBILE_000079', '개인정보이용')}</Text>}
            {category === 'LT' && <Text>{title || trMsg('MOBILE_000120', '위치기반서비스이용 동의')}</Text>}
          </Text>

          <Divider style={{ backgroundColor: 'gray' }} />
          {category === 'UT' && <Text>{termContent('UT', engMode)}</Text>}
          {category === 'PT' && <Text>{termContent('PT', engMode)}</Text>}
          {category === 'LT' && <Text>{termContent('LT', engMode)}</Text>}
        </ScrollView>
        <TouchableOpacity
          style={{
            height: 48,
            backgroundColor: '#999FA8',
            borderBottomStartRadius: 8,
            borderBottomEndRadius: 8,
            justifyContent: 'center',
            alignItems: 'center',
          }}
          onPress={() => {
            onConfirm();
          }}
        >
          <Text
            style={{
              color: '#ffffff',
              fontSize: 18,
              fontWeight: '700',
            }}
          >
            {confirmLabel}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default TermsPiece;
