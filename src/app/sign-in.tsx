import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { isTestMode, requestSignInCode, signIn, type SignInChoice, type SignInCounts } from '@/lib/auth';
import { GoldButton } from '@/components/ui';
import { MOCK_CODE } from '@/lib/backend/mock';
import { plural, tr } from '@/lib/i18n';
import { colors, fonts, radius } from '@/theme';

/** The device has cards from before signing in and the account has some too: keep both, or not? */
const askMerge = ({ device, cloud }: SignInCounts) =>
  new Promise<SignInChoice>((resolve) =>
    Alert.alert(
      tr('要合併手機上的資料嗎？', 'Merge this phone’s cards?'),
      tr(
        `這支手機上有 ${device} 張未登入時加入的卡片，這個帳號在雲端已經有 ${cloud} 張。`,
        `This phone has ${device} ${plural(device, 'card', 'cards')} added while signed out, and this account already has ${cloud} in the cloud.`,
      ),
      [
        { text: tr('合併到帳號', 'Merge into account'), onPress: () => resolve('merge') },
        { text: tr('只用帳號的資料', 'Use account data only'), style: 'destructive', onPress: () => resolve('cloud') },
        { text: tr('取消登入', 'Cancel sign-in'), style: 'cancel', onPress: () => resolve('cancel') },
      ],
      { cancelable: false },
    ),
  );

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SignInScreen() {
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const send = () =>
    run(async () => {
      await requestSignInCode(email);
      setStep('code');
    });

  const verify = () =>
    run(async () => {
      // Cancelled: the code is used up, so close; signing in again sends a new one.
      await signIn(email, code, askMerge);
      router.back();
    });

  const canSend = EMAIL_RE.test(email.trim()) && !busy;
  const canVerify = /^\d{6,10}$/.test(code.trim()) && !busy;

  return (
    // Shown as a modal sheet without a system header (its translucent bar would cover the content).
    <ScrollView
      style={styles.fill}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets>
      <Pressable style={styles.close} hitSlop={10} onPress={() => router.back()}>
        <Text style={styles.link}>{tr('取消', 'Cancel')}</Text>
      </Pressable>
      <View style={styles.brand}>
        <Image source={require('../../assets/images/splash-mark.png')} style={styles.mark} />
        <Image source={require('../../assets/images/splash-wordmark.png')} style={styles.wordmark} />
      </View>
        {step === 'email' ? (
          <>
            <Text style={styles.title}>{tr('登入或註冊', 'Sign in or sign up')}</Text>
            <Text style={styles.muted}>
              {tr(
                '輸入 Email，我們會寄一組驗證碼給你。第一次使用會自動建立帳號，不需要密碼。',
                'Enter your email and we’ll send you a code. First time? An account is created automatically. No password needed.',
              )}
            </Text>
            <TextInput
              style={styles.input}
              placeholder="you@example.com"
              placeholderTextColor={colors.textFaint}
              selectionColor={colors.gold}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              keyboardType="ascii-capable"
              textContentType="emailAddress"
              returnKeyType="send"
              onSubmitEditing={() => canSend && send()}
              autoFocus
            />
            <GoldButton label={tr('寄送驗證碼', 'Send code')} disabled={!canSend} busy={busy} onPress={send} />
          </>
        ) : (
          <>
            <Text style={styles.title}>{tr('輸入驗證碼', 'Enter code')}</Text>
            <Text style={styles.muted}>
              {tr(
                `驗證碼已寄到 ${email.trim()}，請查看信箱（也看一下垃圾郵件）。`,
                `We sent a code to ${email.trim()}. Check your inbox (and your spam folder).`,
              )}
            </Text>
            <TextInput
              style={[styles.input, styles.codeInput]}
              placeholder="123456"
              placeholderTextColor={colors.textFaint}
              selectionColor={colors.gold}
              value={code}
              onChangeText={(t) => setCode(t.replace(/\D/g, ''))}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              maxLength={10}
              autoFocus
            />
            <GoldButton label={tr('登入', 'Sign in')} disabled={!canVerify} busy={busy} onPress={verify} />
            <Pressable onPress={() => (setStep('email'), setCode(''), setError(null))}>
              <Text style={styles.link}>{tr('換一個 Email', 'Use a different email')}</Text>
            </Pressable>
          </>
        )}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {isTestMode ? (
          <View style={styles.testBanner}>
            <Text style={styles.testBannerText}>
              {tr(
                `測試模式：不會真的寄信，任何 Email 都可以，驗證碼固定是 ${MOCK_CODE}。`,
                `Test mode: no email is sent. Any email works, and the code is always ${MOCK_CODE}.`,
              )}
            </Text>
          </View>
        ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg, backgroundImage: 'radial-gradient(ellipse at 50% 0%, rgba(233,203,131,0.14) 0%, rgba(11,11,13,0) 60%)' },
  content: { padding: 24, paddingTop: 16, gap: 14 },
  close: { alignSelf: 'flex-end' },
  brand: { alignItems: 'center', gap: 10, marginTop: 8, marginBottom: 18 },
  mark: { width: 88, height: 88 },
  wordmark: { width: 156, height: 26 },
  title: { color: colors.text, fontSize: 24, fontWeight: '700', letterSpacing: 0.5 },
  muted: { color: colors.textMuted, fontSize: 14, lineHeight: 21 },
  input: {
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 17,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  codeInput: { fontSize: 26, letterSpacing: 8, textAlign: 'center', fontFamily: fonts.displayMedium, color: colors.goldLight, fontVariant: ['tabular-nums'] },
  link: { color: colors.gold, fontSize: 15, textAlign: 'center' },
  error: { color: colors.danger, fontSize: 14 },
  testBanner: { backgroundColor: 'rgba(233,203,131,0.10)', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong, borderRadius: radius.sm, padding: 10, marginTop: 8 },
  testBannerText: { color: colors.gold, fontSize: 13, lineHeight: 18 },
});
