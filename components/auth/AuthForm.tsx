import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { AndroidSymbol, SFSymbol } from 'expo-symbols';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchFontFamily } from '@/constants/stitch';

const TEAL = '#0B4D47';

type FieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'words';
  keyboardType?: 'default' | 'email-address' | 'phone-pad' | 'number-pad';
  maxLength?: number;
  ios?: SFSymbol;
  android?: AndroidSymbol;
};

export function AuthField({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  autoCapitalize = 'none',
  keyboardType = 'default',
  maxLength,
  ios = 'envelope',
  android = 'mail',
}: FieldProps) {
  const [visible, setVisible] = useState(false);
  const hidden = Boolean(secureTextEntry) && !visible;
  return (
    <View style={styles.field}>
      <MaterialSymbol ios={ios} android={android} size={18} color="#5C6B67" />
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? label}
        placeholderTextColor="#8A8B86"
        secureTextEntry={hidden}
        autoCapitalize={autoCapitalize}
        keyboardType={keyboardType}
        maxLength={maxLength}
        style={styles.input}
      />
      {secureTextEntry ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={visible ? `Hide ${label}` : `Show ${label}`}
          onPress={() => setVisible((current) => !current)}
          style={styles.eye}>
          <MaterialSymbol ios={visible ? 'eye.slash' : 'eye'} android={visible ? 'visibility_off' : 'visibility'} size={18} color="#5C6B67" />
        </Pressable>
      ) : null}
    </View>
  );
}

export function AuthScreen({
  title,
  subtitle,
  illustration = 'login',
  children,
}: {
  title: string;
  subtitle: string;
  illustration?: 'login' | 'register' | 'reset' | 'unlock';
  children: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const desktop = width >= 768;
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.scroll, desktop && styles.scrollDesktop]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={[styles.card, desktop && styles.cardDesktop]}>
            <View style={styles.brand}>
              <Image
                accessibilityLabel="Family OS"
                source={require('@/assets/images/icon.png')}
                resizeMode="cover"
                style={styles.logo}
              />
              <Text style={styles.brandName}>Family OS</Text>
            </View>
            <AuthArt kind={illustration} />
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.subtitle}>{subtitle}</Text>
            <View style={styles.form}>{children}</View>
            <View style={styles.waves}>
              <View style={styles.waveMint} />
              <View style={styles.wavePeach} />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function AuthArt({ kind }: { kind: 'login' | 'register' | 'reset' | 'unlock' }) {
  if (kind === 'register') {
    return (
      <View style={styles.art}>
        <MaterialSymbol ios="checklist" android="assignment_turned_in" size={42} color="#7BC4A8" />
        <View style={styles.artBadge}>
          <MaterialSymbol ios="person.2.fill" android="group" size={18} color="#C45C26" />
        </View>
      </View>
    );
  }
  if (kind === 'reset') {
    return (
      <View style={styles.art}>
        <MaterialSymbol ios="envelope" android="mail" size={42} color="#C45C26" />
        <View style={styles.artBadge}>
          <MaterialSymbol ios="lock.fill" android="lock" size={16} color="#C45C26" />
        </View>
      </View>
    );
  }
  if (kind === 'unlock') {
    return (
      <View style={styles.art}>
        <MaterialSymbol ios="lock.shield" android="encrypted" size={42} color="#7BC4A8" />
      </View>
    );
  }
  return (
    <View style={styles.art}>
      <MaterialSymbol ios="house" android="home" size={46} color="#7BC4A8" />
      <View style={styles.artHeart}>
        <MaterialSymbol ios="heart.fill" android="favorite" size={16} color="#E07A5F" />
      </View>
    </View>
  );
}

export function AuthButton({
  label,
  onPress,
  busy,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" disabled={busy} onPress={onPress} style={[styles.button, busy && styles.buttonBusy]}>
      {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonLabel}>{label}</Text>}
    </Pressable>
  );
}

export function AuthError({ message }: { message: string | null }) {
  if (!message) return null;
  return <Text style={styles.error}>{message}</Text>;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F7F1E8',
  },
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 20,
  },
  scrollDesktop: {
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  card: {
    width: '100%',
    overflow: 'hidden',
    borderRadius: 24,
    backgroundColor: '#FFFcf8',
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 40,
    shadowColor: '#1B1C1A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 18,
    elevation: 3,
  },
  cardDesktop: {
    maxWidth: 420,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logo: {
    width: 32,
    height: 32,
    borderRadius: 8,
  },
  brandName: {
    fontFamily: stitchFontFamily,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    color: TEAL,
  },
  art: {
    alignSelf: 'center',
    width: 88,
    height: 72,
    marginTop: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  artHeart: {
    position: 'absolute',
    top: 4,
    right: 10,
  },
  artBadge: {
    position: 'absolute',
    right: 8,
    bottom: 8,
  },
  title: {
    marginTop: 8,
    fontFamily: stitchFontFamily,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    color: '#1B1C1A',
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 8,
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 22,
    color: '#5C534C',
    textAlign: 'center',
  },
  form: {
    marginTop: 22,
    gap: 12,
  },
  field: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E7E2D8',
    backgroundColor: '#FFFFFF',
  },
  input: {
    flex: 1,
    minWidth: 0,
    height: 52,
    fontFamily: stitchFontFamily,
    fontSize: 16,
    color: '#1B1C1A',
    paddingVertical: 0,
  },
  eye: {
    padding: 4,
  },
  button: {
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: TEAL,
    marginTop: 6,
  },
  buttonBusy: {
    opacity: 0.85,
  },
  buttonLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  error: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 20,
    color: '#BA1A1A',
  },
  waves: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 18,
  },
  waveMint: {
    position: 'absolute',
    left: -20,
    right: 80,
    bottom: -10,
    height: 28,
    borderRadius: 20,
    backgroundColor: '#D7EFE6',
  },
  wavePeach: {
    position: 'absolute',
    left: 90,
    right: -16,
    bottom: -12,
    height: 30,
    borderRadius: 20,
    backgroundColor: '#F8D7C4',
  },
});
