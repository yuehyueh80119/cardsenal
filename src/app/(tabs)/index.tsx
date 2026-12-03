import { CameraView, useCameraPermissions } from 'expo-camera';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FinishToggle, FOIL_COLOR } from '@/components/finish-toggle';
import { cardBySlug, cardIndex } from '@/lib/card-index';
import { addToInventory, refFromIndex, useSettings } from '@/lib/inventory';
import { matchCards, type MatchCandidate } from '@/lib/match';
import { ocrAvailable, recognizeLines } from '@/lib/ocr';
import { finishPrice, formatUsd } from '@/lib/prices';

/** Edition (if the footer was read) and its TCGplayer price in the chosen finish; the default edition's otherwise. */
function ResultMeta({ candidate: c, foil }: { candidate: MatchCandidate; foil: boolean }) {
  const price = finishPrice(c.editionUuid ?? cardBySlug.get(c.slug)?.d, foil);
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
const AUTO_INTERVAL_MS = 800;
/** Frames in a row without a confident match before the same card can be detected again. */
const AUTO_MISSES_TO_RESET = 2;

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
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [torch, setTorch] = useState(false);
  const [focused, setFocused] = useState(true);
  const [state, setState] = useState<ScanState>({ kind: 'idle' });
  const { showOcrText } = useSettings();
  /** add scanned cards as foils (kept while scanning a stack of foils) */
  const [foil, setFoil] = useState(false);
  /** `slug:finish` added to the inventory from the current results (for the button feedback) */
  const [added, setAdded] = useState<Record<string, true>>({});
  const addedKey = (c: MatchCandidate) => `${c.slug}:${foil ? 'foil' : 'normal'}`;
  /** keep reading the camera and show a card as soon as it is recognized, no shutter needed */
  const [auto, setAuto] = useState(ocrAvailable);
  /** a capture or OCR is running (auto or manual); the other waits */
  const busy = useRef(false);
  /** the card auto-scan is showing, so it isn't shown again while it stays in view */
  const autoSlug = useRef<string | null>(null);
  const autoMisses = useRef(0);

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
        try {
          uri = (await camera.takePictureAsync({ quality: 0.5, shutterSound: false })).uri;
          const lines = stopped ? [] : await recognizeLines(uri);
          const candidates = matchCards(lines, cardIndex);
          const top = candidates[0];
          if (stopped) {
            // screen left while reading
          } else if (top && top.score >= CONFIDENT) {
            autoMisses.current = 0;
            if (top.slug !== autoSlug.current) {
              autoSlug.current = top.slug;
              setAdded({});
              setState({ kind: 'done', candidates, ocrText: lines.map((l) => l.text).join(' / ') });
            }
          } else if (++autoMisses.current >= AUTO_MISSES_TO_RESET) {
            autoSlug.current = null; // card taken away: the same card can be detected again
          }
        } catch {
          // a missed frame (camera busy, blurry photo) is fine: try again on the next one
        } finally {
          busy.current = false;
          if (uri) deletePhoto(uri);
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
      setAdded({});
      autoSlug.current = candidates[0]?.slug ?? null;
      setState({ kind: 'done', candidates, ocrText: lines.map((l) => l.text).join(' / ') });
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

  // Uses the built-in card index, so adding works offline and instantly.
  const add = (c: MatchCandidate) => {
    const entry = cardBySlug.get(c.slug);
    if (!entry) return;
    addToInventory(refFromIndex(entry, c.editionUuid, foil));
    setAdded((a) => ({ ...a, [addedKey(c)]: true }));
  };

  const top = state.kind === 'done' ? state.candidates[0] : undefined;

  const renderResults = () => (
    <>
      {state.kind === 'scanning' && (
        <View style={styles.panel}>
          <ActivityIndicator color="#fff" />
          <Text style={styles.muted}>辨識中…</Text>
        </View>
      )}

      {state.kind === 'error' && (
        <View style={styles.panel}>
          <Text style={styles.error}>辨識失敗：{state.message}</Text>
        </View>
      )}

      {state.kind === 'done' && (
        <View style={styles.panel}>
          {top ? (
            <>
              <View style={styles.panelHeader}>
                <Text style={styles.muted}>{top.score >= CONFIDENT ? '辨識結果' : '可能是這張？'}</Text>
                <FinishToggle foil={foil} onChange={setFoil} />
              </View>
              <ScrollView style={styles.results}>
                {state.candidates.map((c, i) => (
                  <Pressable key={c.slug} style={[styles.result, i === 0 && styles.resultTop]} onPress={() => open(c)}>
                    <View style={styles.resultText}>
                      <Text style={styles.resultName} numberOfLines={1}>
                        {c.name}
                      </Text>
                      <ResultMeta candidate={c} foil={foil} />
                    </View>
                    <Text style={styles.score}>{Math.round(c.score * 100)}%</Text>
                    <Pressable
                      accessibilityLabel={`把 ${c.name}${foil ? '（閃卡）' : ''} 加入庫存`}
                      hitSlop={6}
                      style={[styles.addButton, foil && styles.addButtonFoil, added[addedKey(c)] && styles.addButtonDone]}
                      disabled={!!added[addedKey(c)]}
                      onPress={() => add(c)}>
                      <Text style={styles.addButtonText}>
                        {added[addedKey(c)] ? '已加入' : foil ? '＋ 閃卡' : '＋ 庫存'}
                      </Text>
                    </Pressable>
                  </Pressable>
                ))}
              </ScrollView>
              {showOcrText ? (
                <Text style={styles.muted} numberOfLines={6}>
                  辨識文字：{state.ocrText}
                </Text>
              ) : null}
            </>
          ) : (
            <>
              <Text style={styles.error}>找不到符合的卡片</Text>
              <Text style={styles.muted} numberOfLines={2}>
                讀到的文字：{state.ocrText || '（沒有讀到文字）'}
              </Text>
              <Text style={styles.muted}>請靠近一點、避免反光，或改用手動搜尋。</Text>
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
        <Text style={styles.title}>需要相機權限</Text>
        <Text style={styles.muted}>用相機拍下卡片，才能辨識卡名並查詢資料。</Text>
        <Pressable
          style={styles.primaryButton}
          onPress={() => (permission.canAskAgain ? requestPermission() : Linking.openSettings())}>
          <Text style={styles.primaryButtonText}>{permission.canAskAgain ? '允許使用相機' : '前往設定開啟'}</Text>
        </Pressable>
        <Pressable onPress={pickPhoto}>
          <Text style={styles.link}>從相簿選取卡片照片</Text>
        </Pressable>
        <Pressable onPress={() => router.push('/search')}>
          <Text style={styles.link}>改用手動搜尋</Text>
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
          onCameraReady={() => setReady(true)}
        />
      )}

      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <Text style={styles.appTitle}>Cardsenal</Text>
          <View style={styles.row}>
            {ocrAvailable && (
              <Pressable
                accessibilityLabel={auto ? '關閉自動辨識' : '開啟自動辨識'}
                style={[styles.chip, auto && styles.chipOn]}
                onPress={() => setAuto((a) => !a)}>
                <Text style={styles.chipText}>{auto ? '自動：開' : '自動：關'}</Text>
              </Pressable>
            )}
            <Pressable style={styles.chip} onPress={() => setTorch((t) => !t)}>
              <Text style={styles.chipText}>{torch ? '關閉補光' : '補光'}</Text>
            </Pressable>
            <Pressable style={styles.chip} onPress={pickPhoto}>
              <Text style={styles.chipText}>相簿</Text>
            </Pressable>
            <Pressable style={styles.chip} onPress={() => router.push('/search')}>
              <Text style={styles.chipText}>搜尋</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.guideWrap} pointerEvents="none">
          <View style={styles.guide}>
            <View style={styles.nameZone} />
          </View>
          <Text style={styles.hint}>
            {auto ? '把卡片放進框內，對準後會自動辨識' : '把卡片放進框內，卡名對齊上方虛線區'}
          </Text>
        </View>

        <View style={styles.bottom}>
          {renderResults()}

          <Pressable
            accessibilityLabel="掃描卡片"
            style={[styles.shutter, (!ready || state.kind === 'scanning') && styles.disabled]}
            onPress={scan}>
            <View style={styles.shutterInner} />
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'space-between' },
  row: { flexDirection: 'row', gap: 8 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8 },
  appTitle: { color: '#fff', fontSize: 20, fontWeight: '700' },
  chip: { backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  chipOn: { backgroundColor: 'rgba(32,138,239,0.85)' },
  chipText: { color: '#fff', fontSize: 14 },
  guideWrap: { alignItems: 'center', gap: 10 },
  // Grand Archive cards are standard 63 × 88 mm.
  guide: { width: '72%', aspectRatio: 63 / 88, borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)', borderRadius: 14, padding: 10 },
  nameZone: { height: '11%', borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(255,215,0,0.9)', borderRadius: 6 },
  hint: { color: '#fff', fontSize: 13, backgroundColor: 'rgba(0,0,0,0.5)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  bottom: { alignItems: 'center', gap: 12, paddingBottom: 12, paddingHorizontal: 16 },
  panel: { alignSelf: 'stretch', backgroundColor: 'rgba(20,20,24,0.92)', borderRadius: 14, padding: 12, gap: 6 },
  results: { maxHeight: 180 },
  result: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 10, borderRadius: 10, marginTop: 4, backgroundColor: 'rgba(255,255,255,0.06)' },
  resultTop: { backgroundColor: 'rgba(255,215,0,0.18)' },
  resultText: { flex: 1, marginRight: 8 },
  resultName: { color: '#fff', fontSize: 16, fontWeight: '600' },
  resultEdition: { color: '#ffd700', fontSize: 12, marginTop: 2 },
  resultPrice: { color: '#7cd992', fontWeight: '600' },
  addButton: { marginLeft: 10, minWidth: 76, alignItems: 'center', backgroundColor: '#208AEF', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  addButtonFoil: { backgroundColor: FOIL_COLOR },
  panelHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  addButtonDone: { backgroundColor: '#2f6b3a' },
  addButtonText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  score: { color: '#bbb', fontSize: 13, fontVariant: ['tabular-nums'] },
  title: { color: '#fff', fontSize: 20, fontWeight: '700' },
  muted: { color: '#b0b4ba', fontSize: 14, textAlign: 'left' },
  error: { color: '#ff8a80', fontSize: 15, fontWeight: '600' },
  link: { color: '#7cc4ff', fontSize: 15, marginTop: 8 },
  primaryButton: { backgroundColor: '#208AEF', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, marginTop: 8 },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  shutter: { width: 74, height: 74, borderRadius: 37, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#fff' },
  disabled: { opacity: 0.4 },
});
