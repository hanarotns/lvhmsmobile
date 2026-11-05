import { trMsg, useLanguageVersion } from '@/src/i18n';
import * as icon from '@/src/assets/images';
import Text from '@/src/components/CustomText';
import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

const LVNoData = (props: any) => {
  useLanguageVersion();
  const { data, mainColor, style, reqApproval, message = trMsg('MOBILE_000598', '데이터가 없습니다.') } = props;
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#FFF',
      }}
    >
      <Image source={icon.ico_nodata} />
      <Text
        style={{
          marginTop: 24,
          fontWeight: '600',
          fontSize: 16,
          color: '#6A727B',
        }}
      >
        {message}
      </Text>
    </View>
  );
};
export default LVNoData;

const styles = StyleSheet.create({});
