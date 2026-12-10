import { CameraView, useCameraPermissions } from 'expo-camera';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, Vibration, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ToastHost } from '@/components/toast';
import { EmptyState, GoldButton, PillButton } from '@/components/ui';
import { cardBySlug, cardIndex } from '@/lib/card-index';
import { isZh, tr } from '@/lib/i18n';
import { useSettings } from '@/lib/inventory';
import { matchCards, type MatchCandidate } from '@/lib/match';
import { ocrAvailable, recognizeLines } from '@/lib/ocr';
import { formatUsd, priceFor, usePrices } from '@/lib/prices';
import { colors, gradients, radius } from '@/theme';

const WORDMARK = require('../../../assets/images/splash-wordmark.png');

/** Edition (if the footer was read) and its TCGplayer price; the default edition's otherwise. */
function ResultMeta({ candidate: c }: { candidate: MatchCandidate }) {
  const price = priceFor(c.editionUuid ?? cardBySlug.get(c.slug)?.d, 'normal');
  if (!c.editionLabel && price == null) return null;
  return (
    <Text style={styles.resultEdition} numberOfLines={1}>
      {c.editionLabel ?? ''}
      {c.editionLabel && price != null ? ' · ' : ''}
      {price != null ? <Text style={styles.resultPrice}>{formatUsd(price)}</Text> : null}
    </Text>
  );
}

/** Below this similarity a match is shown as a guess rather than a confident result. */
const CONFIDENT = 0.8;

/** Pause between automatic captures while auto-scan is on. */
const AUTO_INTERVAL_MS = 250;
/** Frames in a row without a confident match before the same card can be detected again. */
const AUTO_MISSES_TO_RESET = 2;
/**
 * Frames auto-scan waits for the footer (set + number) after the name is read: the small print is
 * often still blurry on the first frame, and without it the sheet can't show the right edition.
 */
const AUTO_FOOTER_WAITS = 2;
/**
 * iOS otherwise shoots at the sensor's full size (about 1860×4032 after cropping). 1080p photos
 * (886×1920) still read the footer as well on an iPhone and are often 200 ms quicker to take.
 * Android sizes depend on the device (getAvailablePictureSizesAsync), so it keeps its default.
 */
const PICTURE_SIZE = Platform.OS === 'ios' ? '1920x1080' : undefined;

/** Auto-scan photos are only read once; remove them so the cache doesn't fill up. */
function deletePhoto(uri: string) {
  try {
    new File(uri).delete();
  } catch {
    // already gone, or not ours to delete
  }
}

type ScanState =
  | { kind: 'idle' }
  | { kind: 'scanning' }
  | { kind: 'done'; candidates: MatchCandidate[]; ocrText: string }
  | { kind: 'error'; message: string };

export default function ScanScreen() {
  usePrices(); // re-render when new prices arrive
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [torch, setTorch] = useState(false);
  const [focused, setFocused] = useState(true);
  const [state, setState] = useState<ScanState>({ kind: 'idle' });
  const { showOcrText } = useSettings();
  /** keep reading the camera and show a card as soon as it is recognized, no shutter needed */
  const [auto, setAuto] = useState(ocrAvailable);
  /** a capture or OCR is running (auto or manual); the other waits */
  const busy = useRef(false);
  /** the card auto-scan is showing, so it isn't shown again while it stays in view */
  const autoSlug = useRef<string | null>(null);
  const autoMisses = useRef(0);
  /** frames already waited for the footer of the card being read */
  const footerWaits = useRef<{ slug: string; frames: number } | null>(null);
  /**
   * The photo a card was recognized in. The camera is released while the edition sheet is open,
   * so this still frame stays behind the sheet instead of a black screen, until the camera is back.
   */
  const [frozen, setFrozen] = useState<string | null>(null);
  const freeze = (uri: string) =>
    setFrozen((old) => {
      if (old && old !== uri) deletePhoto(old);
      return uri;
    });
  const unfreeze = () =>
    setFrozen((old) => {
      if (old) deletePhoto(old);
      return null;
    });
  /** A scanned card: the same edition sheet as ＋ in the 資料庫 list, with the edition read from the footer first. */
  const pick = (c: MatchCandidate) =>
    router.push({ pathname: '/add/[slug]', params: { slug: c.slug, edition: c.editionUuid ?? '', unknown: c.unknownEdition ?? '' } });

  // Release the camera while another screen is on top.
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => {
        setFocused(false);
        setReady(false);
      };
    }, []),
  );

  // Auto-scan: take a silent photo, read it, and show the result only when it is confident and a
  // different card from the one on screen. Uses the same camera and OCR as the shutter button.
  useEffect(() => {
    if (!auto || !focused || !ready) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      const camera = cameraRef.current;
      if (!stopped && camera && !busy.current) {
        busy.current = true;
        let uri: string | undefined;
        let keep = false;
        try {
          const t0 = Date.now();
          uri = (await camera.takePictureAsync({ quality: 0.5, shutterSound: false })).uri;
          const t1 = Date.now();
          const lines = stopped ? [] : await recognizeLines(uri);
          const t2 = Date.now();
          const candidates = matchCards(lines, cardIndex);
          const top = candidates[0];
          if (__DEV__) {
            // Scan timing, shown in the dev server log: capture / OCR / match, and what was read.
            const read = top ? `${top.name} ${top.score.toFixed(2)} ${top.editionLabel ?? top.unknownEdition ?? 'no footer'}` : 'no card';
            console.log(`[scan] capture ${t1 - t0}ms · ocr ${t2 - t1}ms · match ${Date.now() - t2}ms · ${lines.length} lines · ${read}`);
          }
          if (stopped) {
            // screen left while reading
          } else if (top && top.score >= CONFIDENT) {
            autoMisses.current = 0;
            const footerRead = !!(top.editionUuid || top.unknownEdition);
            const waited = footerWaits.current?.slug === top.slug ? footerWaits.current.frames : 0;
            if (top.slug !== autoSlug.current && !footerRead && waited < AUTO_FOOTER_WAITS) {
              footerWaits.current = { slug: top.slug, frames: waited + 1 };
            } else if (top.slug !== autoSlug.current) {
              footerWaits.current = null;
              autoSlug.current = top.slug;
              Vibration.vibrate();
              keep = true;
              freeze(uri);
              setState({ kind: 'done', candidates, ocrText: lines.map((l) => l.text).join(' / ') });
              pick(top);
            }
          } else if (++autoMisses.current >= AUTO_MISSES_TO_RESET) {
            autoSlug.current = null; // card taken away: the same card can be detected again
          }
        } catch {
          // a missed frame (camera busy, blurry photo) is fine: try again on the next one
        } finally {
          busy.current = false;
          if (uri && !keep) deletePhoto(uri);
        }
      }
      if (!stopped) timer = setTimeout(tick, AUTO_INTERVAL_MS);
    };
    timer = setTimeout(tick, AUTO_INTERVAL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [auto, focused, ready]);

  /** Runs OCR + name matching on a photo, from the camera or the photo library. */
  const analyze = async (getUri: () => Promise<string | null>, opts: { showProgressFirst: boolean }) => {
    if (state.kind === 'scanning' || busy.current) return;
    busy.current = true;
    // For the camera the spinner shows right away; for the photo library only once a photo is picked.
    if (opts.showProgressFirst) setState({ kind: 'scanning' });
    try {
      const uri = await getUri();
      if (!uri) return setState({ kind: 'idle' });
      setState({ kind: 'scanning' });
      const lines = await recognizeLines(uri);
      const candidates = matchCards(lines, cardIndex);
      autoSlug.current = candidates[0]?.slug ?? null;
      setState({ kind: 'done', candidates, ocrText: lines.map((l) => l.text).join(' / ') });
      if (candidates[0] && candidates[0].score >= CONFIDENT) {
        freeze(uri);
        pick(candidates[0]);
      }
    } catch (err) {
      setState({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
    } finally {
      busy.current = false;
    }
  };

  const scan = () => {
    const camera = cameraRef.current;
    if (!camera || !ready) return;
    analyze(async () => (await camera.takePictureAsync({ quality: 0.8, shutterSound: false })).uri, {
      showProgressFirst: true,
    });
  };

  const pickPhoto = () =>
    analyze(
      async () => {
        const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
        return res.canceled ? null : res.assets[0].uri;
      },
      { showProgressFirst: false },
    );

  const open = (c: MatchCandidate) =>
    router.push({ pathname: '/card/[slug]', params: { slug: c.slug, edition: c.editionUuid ?? '' } });


  const top = state.kind === 'done' ? state.candidates[0] : undefined;
  // A confident match opens the edition sheet (see pick), so the list below is only for guesses.
  const confident = !!top && top.score >= CONFIDENT;

  const renderResults = () => (
    <>
      {state.kind === 'scanning' && (
        <View style={styles.panel}>
          <ActivityIndicator color={colors.gold} />
          <Text style={styles.muted}>{tr('辨識中…', 'Reading the card…')}</Text>
        </View>
      )}

      {state.kind === 'error' && (
        <View style={styles.panel}>
          <Text style={styles.error}>
            {tr('辨識失敗：', 'Scan failed: ')}
            {state.message}
          </Text>
        </View>
      )}

      {state.kind === 'done' && !confident && (
        <View style={styles.panel}>
          {top ? (
            <>
              <View style={styles.panelHeader}>
                <Text style={styles.muted}>{tr('可能是這張？', 'Is it one of these?')}</Text>
              </View>
              <ScrollView style={styles.results}>
                {state.candidates.map((c, i) => {
                  return (
                    <Pressable key={c.slug} style={[styles.result, i === 0 && styles.resultTop]} onPress={() => open(c)}>
                      <View style={styles.resultText}>
                        <Text style={styles.resultName} numberOfLines={1}>
                          {c.name}
                        </Text>
                        <ResultMeta candidate={c} />
                      </View>
                      <Text style={styles.score}>{Math.round(c.score * 100)}%</Text>
                      <PillButton
                        label={tr('＋ 庫存', '+ Collection')}
                        accessibilityLabel={tr(`選擇 ${c.name} 的版本加入庫存`, `Choose an edition of ${c.name} to add to collection`)}
                        onPress={() => pick(c)}
                      />
                    </Pressable>
                  );
                })}
              </ScrollView>
              {showOcrText ? (
                <Text style={styles.muted} numberOfLines={6}>
                  {tr('辨識文字：', 'Recognized text: ')}
                  {state.ocrText}
                </Text>
              ) : null}
            </>
          ) : (
            <>
              <Text style={styles.error}>{tr('找不到符合的卡片', 'No matching card')}</Text>
              <Text style={styles.muted} numberOfLines={2}>
                {tr('讀到的文字：', 'Text read: ')}
                {state.ocrText || tr('（沒有讀到文字）', '(no text)')}
              </Text>
              <Text style={styles.muted}>{tr('請靠近一點、避免反光，或改用手動搜尋。', 'Move closer and avoid glare, or search manually.')}</Text>
            </>
          )}
        </View>
      )}
    </>
  );

  if (!permission) return <View style={styles.fill} />;

  if (!permission.granted) {
    return (
      <SafeAreaView style={[styles.fill, styles.center]}>
        <EmptyState
          title={tr('用相機掃描卡片', 'Scan cards with the camera')}
          body={tr(
            '拍下卡片就能辨識卡名和版本。照片只在手機上辨識，不會上傳。',
            'Take a photo of a card to read its name and edition. Photos are read on your device and never uploaded.',
          )}
          action={
            <GoldButton
              // App Review 5.1.1(iv): the button before the system prompt must not say "Allow".
              label={permission.canAskAgain ? tr('繼續', 'Continue') : tr('前往設定開啟', 'Open Settings')}
              onPress={() => (permission.canAskAgain ? requestPermission() : Linking.openSettings())}
            />
          }
        />
        <Pressable onPress={pickPhoto}>
          <Text style={styles.link}>{tr('從相簿選取卡片照片', 'Choose a card photo from Photos')}</Text>
        </Pressable>
        <Pressable onPress={() => router.push('/search')}>
          <Text style={styles.link}>{tr('改用手動搜尋', 'Search manually')}</Text>
        </Pressable>
        {renderResults()}
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.fill}>
      {focused && (
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          animateShutter={!auto}
          pictureSize={PICTURE_SIZE}
          onCameraReady={() => {
            setReady(true);
            unfreeze();
          }}
        />
      )}
      {frozen && (!focused || !ready) ? (
        <Image source={{ uri: frozen }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
      ) : null}

      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <Image source={WORDMARK} style={styles.wordmark} accessibilityLabel="Cardsenal" />
          <View style={styles.row}>
            {ocrAvailable && (
              <Pressable
                accessibilityLabel={auto ? tr('關閉自動辨識', 'Turn off auto scan') : tr('開啟自動辨識', 'Turn on auto scan')}
                style={[styles.chip, auto && styles.chipOn]}
                onPress={() => setAuto((a) => !a)}>
                <Text style={[styles.chipText, auto && styles.chipTextOn]}>{auto ? tr('● 自動', '● Auto') : tr('○ 自動', '○ Auto')}</Text>
              </Pressable>
            )}
            <Pressable style={[styles.chip, torch && styles.chipOn]} onPress={() => setTorch((t) => !t)}>
              <Text style={[styles.chipText, torch && styles.chipTextOn]}>{tr('補光', 'Light')}</Text>
            </Pressable>
            <Pressable style={styles.chip} onPress={pickPhoto}>
              <Text style={styles.chipText}>{tr('相簿', 'Photos')}</Text>
            </Pressable>
            <Pressable style={styles.chip} onPress={() => router.push('/search')}>
              <Text style={styles.chipText}>{tr('搜尋', 'Search')}</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.guideWrap} pointerEvents="none">
          <View style={styles.guide}>
            <View style={[styles.corner, styles.cornerTL]} />
            <View style={[styles.corner, styles.cornerTR]} />
            <View style={[styles.corner, styles.cornerBL]} />
            <View style={[styles.corner, styles.cornerBR]} />
            <View style={styles.nameZone} />
          </View>
          <Text style={styles.hint}>
            {auto
              ? tr('把卡片放進框內，對準後會自動辨識', 'Fit the card in the frame to scan it')
              : tr('把卡片放進框內，卡名對齊上方虛線區', 'Fit the card in the frame, name in the dashed box')}
          </Text>
        </View>

        <View style={styles.bottom}>
          {renderResults()}

          {/* Auto-scan reads the camera by itself, so the shutter only shows when it is off. */}
          {auto ? null : (
            <Pressable
              accessibilityLabel={tr('掃描卡片', 'Scan card')}
              style={[styles.shutter, (!ready || state.kind === 'scanning') && styles.disabled]}
              onPress={scan}>
              <View style={styles.shutterInner} />
            </Pressable>
          )}
        </View>
      </SafeAreaView>
      <ToastHost />
    </View>
  );
}

const CORNER = 34;
const glass = {
  backgroundColor: 'rgba(11,11,13,0.62)',
  borderWidth: StyleSheet.hairlineWidth,
  borderColor: colors.borderStrong,
} as const;

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'space-between' },
  row: { flexDirection: 'row', gap: 6 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8 },
  // English chip labels are wider: a smaller wordmark and tighter chips keep the bar on one line
  // on 393pt-wide phones.
  wordmark: isZh ? { width: 120, height: 20 } : { width: 96, height: 16 },
  chip: { ...glass, paddingHorizontal: isZh ? 11 : 9, paddingVertical: 6, borderRadius: radius.pill },
  chipOn: { backgroundColor: colors.gold, backgroundImage: gradients.gold, borderColor: colors.gold },
  chipText: { color: colors.goldLight, fontSize: 13, fontWeight: '600' },
  chipTextOn: { color: colors.onGold, fontWeight: '700' },
  guideWrap: { alignItems: 'center', gap: 12 },
  // Grand Archive cards are standard 63 × 88 mm. Four gold corners, like the logo's scan frame.
  guide: { width: '72%', aspectRatio: 63 / 88, padding: 12 },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: colors.gold },
  cornerTL: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 16 },
  cornerTR: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 16 },
  cornerBL: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 16 },
  cornerBR: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 16 },
  nameZone: { height: '11%', borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(233,203,131,0.75)', borderRadius: 6, backgroundColor: 'rgba(233,203,131,0.06)' },
  hint: { ...glass, color: colors.goldLight, fontSize: 13, paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill, overflow: 'hidden' },
  bottom: { alignItems: 'center', gap: 14, paddingBottom: 12, paddingHorizontal: 16 },
  panel: {
    alignSelf: 'stretch',
    backgroundColor: 'rgba(16,15,19,0.94)',
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
    padding: 12,
    gap: 6,
  },
  results: { maxHeight: 180 },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    marginTop: 4,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  resultTop: {
    backgroundColor: 'rgba(233,203,131,0.10)',
    backgroundImage: 'linear-gradient(120deg, rgba(233,203,131,0.22) 0%, rgba(233,203,131,0.04) 100%)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
  },
  resultText: { flex: 1, marginRight: 8 },
  resultName: { color: colors.text, fontSize: 16, fontWeight: '600' },
  resultEdition: { color: colors.gold, fontSize: 12, marginTop: 2, letterSpacing: 0.5 },
  resultPrice: { color: colors.price, fontWeight: '700' },
  panelHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  score: { color: colors.textMuted, fontSize: 12, marginRight: 10, fontVariant: ['tabular-nums'] },
  muted: { color: colors.textSecondary, fontSize: 14, textAlign: 'left' },
  error: { color: colors.danger, fontSize: 15, fontWeight: '600' },
  link: { color: colors.gold, fontSize: 15, marginTop: 4 },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 3,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 0 24px rgba(233,203,131,0.35)',
  },
  shutterInner: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.gold, backgroundImage: gradients.gold },
  disabled: { opacity: 0.4 },
});
