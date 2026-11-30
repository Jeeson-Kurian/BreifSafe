/** Small building blocks shared by the screens. */
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, font, radius, space } from '../theme';

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

export function Button(props: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const variant = props.variant ?? 'primary';
  const inactive = props.disabled === true || props.busy === true;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: props.busy === true }}
      onPress={inactive ? undefined : props.onPress}
      style={({ pressed }) => [
        styles.button,
        buttonStyles[variant],
        inactive && styles.buttonDisabled,
        pressed && !inactive && styles.buttonPressed,
        props.style,
      ]}
    >
      {props.busy ? (
        <ActivityIndicator color={variant === 'primary' || variant === 'danger' ? '#fff' : colors.brand} />
      ) : (
        <Text style={[styles.buttonText, variant === 'primary' || variant === 'danger' ? styles.buttonTextLight : styles.buttonTextDark]}>
          {props.label}
        </Text>
      )}
    </Pressable>
  );
}

export function Card(props: { title?: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.card, props.style]}>
      {props.title ? (
        <Text accessibilityRole="header" style={styles.cardTitle}>
          {props.title}
        </Text>
      ) : null}
      {props.children}
    </View>
  );
}

export type Tone = 'neutral' | 'device' | 'cloud' | 'warn' | 'ok' | 'danger';

const TONES: Record<Tone, { bg: string; fg: string }> = {
  neutral: { bg: colors.brandSoft, fg: colors.brand },
  device: { bg: colors.okSoft, fg: colors.ok },
  cloud: { bg: colors.cloudSoft, fg: colors.cloud },
  warn: { bg: colors.warnSoft, fg: colors.warn },
  ok: { bg: colors.okSoft, fg: colors.ok },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
};

export function Badge(props: { label: string; tone?: Tone }) {
  const tone = TONES[props.tone ?? 'neutral'];
  return (
    <View style={[styles.badge, { backgroundColor: tone.bg }]}>
      <Text style={[styles.badgeText, { color: tone.fg }]}>{props.label}</Text>
    </View>
  );
}

export function Notice(props: { text: string; tone?: Tone }) {
  const tone = TONES[props.tone ?? 'neutral'];
  return (
    <View accessibilityRole="alert" style={[styles.notice, { backgroundColor: tone.bg }]}>
      <Text style={[styles.noticeText, { color: tone.fg }]}>{props.text}</Text>
    </View>
  );
}

export function Chip(props: { label: string; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: props.selected === true }}
      onPress={props.onPress}
      style={[styles.chip, props.selected && styles.chipSelected]}
    >
      <Text style={[styles.chipText, props.selected && styles.chipTextSelected]}>{props.label}</Text>
    </Pressable>
  );
}

export function Checkbox(props: { checked: boolean; label: string; onChange: (checked: boolean) => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: props.checked }}
      onPress={() => props.onChange(!props.checked)}
      style={styles.checkboxRow}
    >
      <View style={[styles.checkbox, props.checked && styles.checkboxChecked]}>
        {props.checked ? <Text style={styles.checkmark}>✓</Text> : null}
      </View>
      <Text style={styles.checkboxLabel}>{props.label}</Text>
    </Pressable>
  );
}

export function Muted(props: { children: ReactNode }) {
  return <Text style={styles.muted}>{props.children}</Text>;
}

const buttonStyles = StyleSheet.create({
  primary: { backgroundColor: colors.brand },
  secondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.brand },
  danger: { backgroundColor: colors.danger },
  ghost: { backgroundColor: 'transparent' },
});

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: { opacity: 0.45 },
  buttonPressed: { opacity: 0.8 },
  buttonText: { fontSize: font.body, fontWeight: '600' },
  buttonTextLight: { color: '#fff' },
  buttonTextDark: { color: colors.brand },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.sm,
  },
  cardTitle: { fontSize: font.large, fontWeight: '700', color: colors.text },
  badge: { alignSelf: 'flex-start', borderRadius: radius.sm, paddingHorizontal: space.sm, paddingVertical: 2 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  notice: { borderRadius: radius.md, padding: space.md },
  noticeText: { fontSize: font.body, lineHeight: 21 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  chipSelected: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { fontSize: font.small, color: colors.text },
  chipTextSelected: { color: '#fff', fontWeight: '600' },
  checkboxRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingVertical: space.xs },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxChecked: { backgroundColor: colors.brand },
  checkmark: { color: '#fff', fontWeight: '800' },
  checkboxLabel: { flex: 1, fontSize: font.body, color: colors.text, lineHeight: 21 },
  muted: { fontSize: font.small, color: colors.muted, lineHeight: 19 },
});
