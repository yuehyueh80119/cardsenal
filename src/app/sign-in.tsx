import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { isTestMode, requestSignInCode, signIn } from '@/lib/auth';
import { MOCK_CODE } from '@/lib/backend/mock';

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
      await signIn(email, code);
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
        <Text style={styles.link}>取消</Text>
      </Pressable>
        {step === 'email' ? (
          <>
            <Text style={styles.title}>登入或註冊</Text>
            <Text style={styles.muted}>輸入 Email，我們會寄一組驗證碼給你。第一次使用會自動建立帳號，不需要密碼。</Text>
            <TextInput
              style={styles.input}
              placeholder="you@example.com"
              placeholderTextColor="#666"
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
            <Pressable style={[styles.button, !canSend && styles.disabled]} disabled={!canSend} onPress={send}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>寄送驗證碼</Text>}
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.title}>輸入驗證碼</Text>
            <Text style={styles.muted}>驗證碼已寄到 {email.trim()}，請查看信箱（也看一下垃圾郵件）。</Text>
            <TextInput
              style={[styles.input, styles.codeInput]}
              placeholder="123456"
              placeholderTextColor="#666"
              value={code}
              onChangeText={(t) => setCode(t.replace(/\D/g, ''))}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              maxLength={10}
              autoFocus
            />
            <Pressable style={[styles.button, !canVerify && styles.disabled]} disabled={!canVerify} onPress={verify}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>登入</Text>}
            </Pressable>
            <Pressable onPress={() => (setStep('email'), setCode(''), setError(null))}>
              <Text style={styles.link}>換一個 Email</Text>
            </Pressable>
          </>
        )}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {isTestMode ? (
          <View style={styles.testBanner}>
            <Text style={styles.testBannerText}>
              測試模式：不會真的寄信，任何 Email 都可以，驗證碼固定是 {MOCK_CODE}。
            </Text>
          </View>
        ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000' },
  content: { padding: 24, paddingTop: 16, gap: 14 },
  close: { alignSelf: 'flex-end' },
  title: { color: '#fff', fontSize: 24, fontWeight: '700' },
  muted: { color: '#8a8f98', fontSize: 14, lineHeight: 20 },
  input: { backgroundColor: '#1c1c1f', color: '#fff', fontSize: 17, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 14 },
  codeInput: { fontSize: 24, letterSpacing: 6, textAlign: 'center', fontVariant: ['tabular-nums'] },
  button: { backgroundColor: '#208AEF', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  disabled: { opacity: 0.4 },
  link: { color: '#7cc4ff', fontSize: 15, textAlign: 'center' },
  error: { color: '#ff8a80', fontSize: 14 },
  testBanner: { backgroundColor: '#3a3010', borderRadius: 10, padding: 10, marginTop: 8 },
  testBannerText: { color: '#ffd700', fontSize: 13, lineHeight: 18 },
});
