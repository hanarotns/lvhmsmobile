import {
  MaterialSymbolsRounded_400Regular,
  useFonts,
} from '@expo-google-fonts/material-symbols-rounded';
import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

type LocationStatus = 'BEACON' | 'GPS' | 'NONE';

interface LocationStatusBarProps {
  status: LocationStatus;
  locationName: string;
  onRefresh?: () => void;
}

const STATUS_CONFIG = {
  BEACON: {
    icon: '\ue1a7',
    backgroundColor: '#1E8FE6',
    textColor: '#8CCFFF',
  },
  GPS: {
    icon: '\ue0c8',
    backgroundColor: '#16A34A',
    textColor: '#4ADE80',
  },
  NONE: {
    icon: '\ue0c7',
    backgroundColor: '#EF4444',
    textColor: '#FF8B8B',
  },
};

const LocationStatusBar = ({
  status,
  locationName,
  onRefresh,
}: LocationStatusBarProps) => {
  const [fontsLoaded] = useFonts({
    MaterialSymbolsRounded: MaterialSymbolsRounded_400Regular,
  });

  const config = STATUS_CONFIG[status];

  if (!fontsLoaded) {
    return <ActivityIndicator />;
  }

  return (
    <View style={styles.container}>
      <View
        style={[styles.iconCircle, { backgroundColor: config.backgroundColor }]}
      >
        <Text style={styles.statusIcon}>{config.icon}</Text>
      </View>

      <Text
        style={[styles.locationName, { color: config.textColor }]}
        numberOfLines={1}
      >
        {locationName}
      </Text>

      <TouchableOpacity
        onPress={onRefresh}
        style={styles.refreshButton}
        disabled={!onRefresh}
      >
        <Text style={styles.refreshIcon}>{'\ue5d5'}</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    height: 60,
    backgroundColor: '#424356',
    borderRadius: 30,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusIcon: {
    fontFamily: 'MaterialSymbolsRounded',
    fontSize: 24,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  locationName: {
    flex: 1,
    marginLeft: 12,
    fontSize: 18,
    fontWeight: '600',
  },
  refreshButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshIcon: {
    fontFamily: 'MaterialSymbolsRounded',
    fontSize: 28,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
});

export default LocationStatusBar;
