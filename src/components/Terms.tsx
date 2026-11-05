import { trMsg, useLanguageVersion } from '@/src/i18n';
import * as icon from '@/src/assets/images';
import Text from '@/src/components/CustomText';
import { Divider } from '@ui-kitten/components';
import React from 'react';
import { Image, TouchableOpacity, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import termContent from './termContent';

const CheckNText = ({ label, checked }) => {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 8,
      }}
    >
      <TouchableOpacity onPress={() => {}}>
        <Image
          source={
            checked ? icon.ico_checkbox02_check : icon.ico_checkbox02_empty
          }
          resizeMode={'contain'}
          style={{
            width: 28,
            height: 28,
          }}
        />
      </TouchableOpacity>
      <View style={{ width: 8 }} />
      <Text
        style={{
          color: '#000000',
          fontSize: 16,
          fontWeight: '600',
        }}
      >
        {label}
      </Text>
    </View>
  );
};

const Terms = ({
  onConfirm,
  english = false,
  title = trMsg('MOBILE_000355', '약관동의'),
  useTitle = trMsg('MOBILE_000123', '이용약관'),
  privacyTitle = trMsg('MOBILE_000079', '개인정보이용'),
  locationTitle = trMsg('MOBILE_000120', '위치기반서비스이용 동의'),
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
      <Text
        style={{
          color: '#1E2125',
          fontSize: 20,
          fontWeight: '600',
          alignSelf: 'flex-start',
        }}
      >
        {title}
      </Text>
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
            {useTitle}
          </Text>
          <Divider style={{ backgroundColor: 'gray' }} />
          <Text>{termContent('UT', engMode)}</Text>
          <Text
            style={{
              fontSize: 20,
              fontWeight: '800',
            }}
          >
            {privacyTitle}
          </Text>
          <Divider style={{ backgroundColor: 'gray' }} />
          <Text>{termContent('PT', engMode)}</Text>
          <Text
            style={{
              fontSize: 20,
              fontWeight: '800',
            }}
          >
            {locationTitle}
          </Text>
          <Divider style={{ backgroundColor: 'gray' }} />
          <Text>{termContent('LT', engMode)}</Text>
        </ScrollView>
        {/* 나중에 마저 구현 */}
        {/* <View
            style={{
              height: 184, 
              backgroundColor: '#F0F1F2',
              paddingTop: 24, 
              paddingHorizontal: 16, 
            }}
          >
            <CheckNText label={'전체동의'} checked={true} />
            <View
              style={{
                paddingLeft: 8, 
              }}
            >
              <CheckNText label={'[필수] 이용약관에 동의'} />
              <CheckNText label={'[필수] 개인정보이용에 동의'} />
              <CheckNText label={'[필수] 위치기반서비스이용에 동의'} />
            </View>
          </View> */}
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

export default Terms;
