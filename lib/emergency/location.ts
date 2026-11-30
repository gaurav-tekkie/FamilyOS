import * as Location from 'expo-location';
import { Platform, Share } from 'react-native';

export async function shareLiveLocation(): Promise<string> {
  const permission = await Location.getForegroundPermissionsAsync();
  const granted = permission.status === 'granted'
    ? permission
    : await Location.requestForegroundPermissionsAsync();
  if (granted.status !== 'granted') {
    return 'Location permission is needed before this can be shared.';
  }
  const recent = await Location.getLastKnownPositionAsync({ maxAge: 120000 });
  const position = recent ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  const { latitude, longitude } = position.coords;
  const link = `https://maps.google.com/?q=${latitude},${longitude}`;
  const message = `I need help. This is my current location: ${link}`;
  await Share.share(Platform.OS === 'ios' ? { message: 'I need help. This is my current location.', url: link } : { message });
  return 'Location shared.';
}
