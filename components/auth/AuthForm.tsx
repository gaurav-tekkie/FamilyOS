import type { ReactNode } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { stitchColors, stitchFontFamily } from '@/constants/stitch';

type FieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'words';
  keyboardType?: 'default' | 'email-address' | 'phone-pad';
};

export function AuthField({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  autoCapitalize = 'none',
  keyboardType = 'default',
}: FieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={stitchColors.outline}
        secureTextEntry={secureTextEntry}
        autoCapitalize={autoCapitalize}
        keyboardType={keyboardType}
        style={styles.input}
      />
    </View>
  );
}

export function AuthScreen({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Image
            accessibilityLabel="Family OS"
            source={require('@/assets/images/icon.png')}
            resizeMode="cover"
            style={styles.logo}
          />
          <Text style={styles.kicker}>Family OS</Text>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
          <View style={styles.form}>{children}</View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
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
    <Pressable accessibilityRole="button" disabled={busy} onPress={onPress} style={styles.button}>
      {busy ? <ActivityIndicator color={stitchColors.onPrimary} /> : <Text style={styles.buttonLabel}>{label}</Text>}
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
    backgroundColor: stitchColors.surface,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 24,
  },
  logo: {
    width: 64,
    height: 64,
    borderRadius: 16,
    marginBottom: 16,
  },
  kicker: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: stitchColors.secondary,
  },
  title: {
    marginTop: 8,
    fontFamily: stitchFontFamily,
    fontSize: 32,
    lineHeight: 36,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  subtitle: {
    marginTop: 8,
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 22,
    color: stitchColors.onSurfaceVariant,
  },
  form: {
    marginTop: 28,
    gap: 14,
  },
  field: {
    gap: 6,
  },
  label: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  input: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: stitchColors.outlineVariant,
    backgroundColor: stitchColors.surfaceContainerLowest,
    paddingHorizontal: 14,
    fontFamily: stitchFontFamily,
    fontSize: 16,
    color: stitchColors.onSurface,
  },
  button: {
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.primaryContainer,
    marginTop: 8,
  },
  buttonLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 16,
    fontWeight: '700',
    color: stitchColors.onPrimary,
  },
  error: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    color: stitchColors.error,
  },
});
