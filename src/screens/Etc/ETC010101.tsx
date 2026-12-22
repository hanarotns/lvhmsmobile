import { trMsg, useLanguageVersion } from '@/src/i18n';
import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, TouchableOpacity, View } from 'react-native';

import { useEmpStore } from '@/src/stores/empStore';
import { useLoginStore } from '@/src/stores/loginStore';
import { useMenuStore } from '@/src/stores/menuStore';
import { useSessionStore } from '@/src/stores/sessionStore';

import {
  Divider,
  Icon,
  LVLoadingIndicator,
  LVProfileImage,
  Text,
} from '@/src/components';
import LVColors from '@/src/components/LVColors';
import { Fetch, Util } from '@/src/lib';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import 'dayjs/locale/ko';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

const ETC010101 = () => {
  useLanguageVersion();
  const isFocused = useIsFocused();
  const movingScreen = useNavigation();
  const loginInfo = useLoginStore((state) => state.loginInfo);
  const setLoginInfo = useLoginStore((state) => state.setLoginInfo);
  const sessionInfo = useSessionStore((state) => state.sessionInfo);
  const setSessionInfo = useSessionStore((state) => state.setSessionInfo);
  const menuInfo = useMenuStore((state) => state.menuInfo);
  const setMenuInfo = useMenuStore((state) => state.setMenuInfo);
  const empInfo = useEmpStore((state) => state.empInfo);
  const setEmpInfo = useEmpStore((state) => state.setEmpInfo);

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isFocused) {
      mount();
    }
  }, [isFocused]);

  const mount = async () => {
    setLoading(true);
    setLoading(false);
  };

  const logout = async () => {
    Fetch.logout().then((result) => {
      if (result) {
        setSessionInfo(null);
        setEmpInfo(null);
        Util.toastMsg(trMsg('MOBILE_000134', '정상적으로 로그아웃 되었습니다.'));
      }
    });
  };
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
        <View style={{ flex: 1, paddingBottom: insets.bottom }}>
          <View style={styles.section}>
            <TouchableOpacity
              onPress={() => movingScreen.navigate('ETC010201')}
              style={styles.profileCard}
            >
              <View style={styles.profileLeft}>
                <LVProfileImage
                  imgStyle={styles.profileImg}
                  path={empInfo?.PICTURE_PATH}
                />

                <View style={styles.profileContent}>
                  <Text style={styles.profileTitleText}>
                    {`${empInfo?.EMP_NAME_LC} ${empInfo?.POSITION_CODE}`}
                  </Text>

                  <Text style={styles.profileSubText}>{empInfo?.EMP_ID}</Text>
                </View>
              </View>

              <Icon name='chevron-right' color='#8F9BB3' />
            </TouchableOpacity>
          </View>
          <View style={styles.section}>
            <TouchableOpacity
              onPress={() => movingScreen.navigate('ETC010301')}
              style={styles.menuButton}
            >
              <Icon name='view-grid-outline' color='#373747' />
              <Text style={styles.menuText}>{trMsg('MOBILE_000035', '비밀번호 변경')}</Text>
            </TouchableOpacity>
            <Divider />
            <TouchableOpacity
              onPress={() => {
                const isCheckMenuPermi = menuInfo.some(
                  (item) => item.CODE === 'MMCER010101',
                );
                if (isCheckMenuPermi) {
                  movingScreen.navigate('ETC010401');
                } else {
                  Alert.alert(trMsg('MOBILE_000547', '알림'), trMsg('MOBILE_000014', '서비스 준비중입니다.'), [{ text: trMsg('MOBILE_000549', '확인') }]);
                }
              }}
              style={styles.menuButton}
            >
              <Icon name='view-grid-outline' color='#373747' />
              <Text style={styles.menuText}>{trMsg('MOBILE_000438', '증명서 신청')}</Text>
            </TouchableOpacity>
            <Divider />
            <TouchableOpacity
              onPress={() => {
                let isCheckMenuPermi = menuInfo.some(
                  (item) => item.CODE === 'MMLEA030101',
                );
                if (isCheckMenuPermi) {
                  movingScreen.navigate('LEA030101');
                  return;
                }
                isCheckMenuPermi = menuInfo.some(
                  (item) => item.CODE === 'MMLEA020101',
                );
                if (isCheckMenuPermi) {
                  movingScreen.navigate('LEA020101');
                  return;
                }
                Alert.alert(trMsg('MOBILE_000547', '알림'), trMsg('MOBILE_000014', '서비스 준비중입니다.'), [{ text: trMsg('MOBILE_000549', '확인') }]);
              }}
              style={styles.menuButton}
            >
              <Icon name='view-grid-outline' color='#373747' />
              <Text style={styles.menuText}>{trMsg('MOBILE_000370', '연차촉진제')}</Text>
            </TouchableOpacity>
            <Divider />
            <TouchableOpacity
              onPress={() => {
                const isCheckMenuPermi = menuInfo.some(
                  (item) => item.CODE === 'MMROV010101',
                );
                if (isCheckMenuPermi) {
                  movingScreen.navigate('ROV010101');
                } else {
                  Alert.alert(trMsg('MOBILE_000547', '알림'), trMsg('MOBILE_000014', '서비스 준비중입니다.'), [{ text: trMsg('MOBILE_000549', '확인') }]);
                }
              }}
              style={styles.menuButton}
            >
              <Icon name='view-grid-outline' color='#373747' />
              <Text style={styles.menuText}>{trMsg('MOBILE_000689', '시간외 보상')}</Text>
            </TouchableOpacity>
            <Divider />
            <TouchableOpacity
              onPress={() => movingScreen.navigate('PAL010101')}
              style={styles.menuButton}
            >
              <Icon name='view-grid-outline' color='#373747' />
              <Text style={styles.menuText}>{trMsg('MOBILE_000195', '결재선 설정')}</Text>
            </TouchableOpacity>
            <Divider />
            <TouchableOpacity
              onPress={() => {
                const isCheckMenuPermi = menuInfo.some(
                  (item) => item.CODE === 'MMETC010501',
                );
                if (isCheckMenuPermi) {
                  movingScreen.navigate('ETC010501');
                } else {
                  Alert.alert(trMsg('MOBILE_000547', '알림'), trMsg('MOBILE_000014', '서비스 준비중입니다.'), [{ text: trMsg('MOBILE_000549', '확인') }]);
                }
              }}
              style={styles.menuButton}
            >
              <Icon name='view-grid-outline' color='#373747' />
              <Text style={styles.menuText}>{trMsg('MOBILE_000130', '개인프로필')}</Text>
            </TouchableOpacity>
            <Divider />
          </View>
          <View style={styles.floatingButton}>
            <TouchableOpacity onPress={logout} style={styles.menuButton}>
              <Icon name='power-standby' color='#373747' />
              <Text style={styles.menuText}>{trMsg('MOBILE_000253', '로그아웃')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
      {loading && <LVLoadingIndicator />}
    </View>
  );
};
export default ETC010101;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: LVColors.white,
  },
  safeArea: {
    flex: 1,
    backgroundColor: LVColors.white,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderColor: '#E5E9F0',
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
  },
  profileImg: {
    width: 80,
    height: 80,
    borderRadius: 40,
  },
  profileContent: {
    marginLeft: 24,
  },
  profileTitleText: {
    fontWeight: '700',
    fontSize: 20,
  },
  profileSubText: {
    fontWeight: '600',
    fontSize: 16,
    color: '#8F9BB3',
  },
  section: {
    margin: 24,
  },
  menuButton: {
    display: 'flex',
    flexDirection: 'row',
    marginVertical: 12,
    justifyContent: 'flex-start',
    alignItems: 'center',
  },
  menuText: {
    fontWeight: '600',
    fontSize: 16,
    marginLeft: 4,
  },
  floatingButton: {
    position: 'absolute',
    bottom: 0,
    right: 32,
  },
  profileLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
});
