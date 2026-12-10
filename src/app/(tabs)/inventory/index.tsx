import { router, Stack } from "expo-router";
import { useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { FINISH_GROUPS, FinishTabs } from "@/components/finish-tabs";
import {
  CardThumb,
  EmptyState,
  GoldButton,
  PillButton,
  RarityBadge,
  SectionLabel,
  Stepper,
  surface,
} from "@/components/ui";
import { emailCollection, useAuth } from "@/lib/auth";
import { setQuantity, useInventory, type InventoryItem } from "@/lib/inventory";
import { matchesCard } from "@/lib/catalog";
import { finishLabel, finishOf, FINISHES, type Finish } from "@/lib/finish";
import { formatDate, formatNumber, plural, tr } from "@/lib/i18n";
import { formatUsd, itemPrice, usePrices } from "@/lib/prices";
import { colors, fonts, gradients, radius } from "@/theme";

const valueOf = (items: InventoryItem[]) =>
  items.reduce((sum, i) => sum + (itemPrice(i) ?? 0) * i.quantity, 0);
const countOf = (items: InventoryItem[]) =>
  items.reduce((n, i) => n + i.quantity, 0);

export default function InventoryScreen() {
  const items = useInventory();
  const pricesAt = usePrices();
  const total = countOf(items);
  const distinct = new Set(items.map((i) => i.slug)).size;
  const value = valueOf(items);
  const unpriced = items.filter((i) => itemPrice(i) == null).length;
  // The search narrows the tabs and the list; the value above stays the whole collection's.
  const [query, setQuery] = useState("");
  const shown = items.filter((i) => matchesCard(i, query));
  const groups = FINISHES.map((key) => ({
    key,
    ...FINISH_GROUPS[key],
    items: shown.filter((i) => finishOf(i) === key),
  }));
  // Opens on the first tab that has cards; after that the choice stays (unless a search empties it).
  const [picked, setPicked] = useState<Finish>();
  const pickedGroup = groups.find((g) => g.key === picked);
  const current =
    (pickedGroup && (pickedGroup.items.length > 0 || !query)
      ? pickedGroup
      : undefined) ??
    groups.find((g) => g.items.length > 0) ??
    pickedGroup ??
    groups[0];

  // One tap: the inventory and wishlist as an Excel file, emailed to the account's address.
  const { session } = useAuth();
  const [mailing, setMailing] = useState(false);
  const send = async () => {
    setMailing(true);
    try {
      const email = await emailCollection();
      Alert.alert(
        tr("已寄出", "Sent"),
        tr(`Excel 檔已寄到 ${email}，請到信箱查看。`, `The Excel file was sent to ${email}. Check your inbox.`),
      );
    } catch (err) {
      Alert.alert(
        tr("寄送失敗", "Couldn't send"),
        err instanceof Error ? err.message : tr("請稍後再試", "Please try again later."),
      );
    } finally {
      setMailing(false);
    }
  };
  const mailExcel = () => {
    if (!session) return;
    Alert.alert(
      tr("寄送 Excel", "Email as Excel"),
      tr(
        `把庫存與願望清單整理成 Excel 檔，寄到 ${session.user.email}？`,
        `Send your collection and wishlist as an Excel file to ${session.user.email}?`,
      ),
      [
        { text: tr("取消", "Cancel"), style: "cancel" },
        { text: tr("寄送", "Send"), onPress: () => void send() },
      ],
    );
  };

  const decrement = (item: InventoryItem) => {
    if (item.quantity > 1) return setQuantity(item.key, item.quantity - 1);
    Alert.alert(
      tr("移除卡片", "Remove card"),
      tr(
        `要把「${item.name}」（${item.editionLabel}）從庫存移除嗎？`,
        `Remove "${item.name}" (${item.editionLabel}) from your collection?`,
      ),
      [
        { text: tr("取消", "Cancel"), style: "cancel" },
        {
          text: tr("移除", "Remove"),
          style: "destructive",
          onPress: () => setQuantity(item.key, 0),
        },
      ],
    );
  };

  const renderItem = (item: InventoryItem) => {
    const price = itemPrice(item);
    const finish = finishOf(item);
    return (
      <Pressable
        key={item.key}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        onPress={() =>
          router.push({
            pathname: "/card/[slug]",
            params: { slug: item.slug, edition: item.editionUuid },
          })
        }
      >
        <CardThumb image={item.image} finish={finish} />
        <View style={styles.rowText}>
          <Text style={styles.name} numberOfLines={1}>
            {item.name}
          </Text>
          <View style={styles.metaRow}>
            <Text style={styles.muted}>{item.editionLabel}</Text>
            <RarityBadge code={item.rarity} />
          </View>
          {price != null || finish === "special" ? (
            <Text
              style={[
                styles.price,
                finish === "foil" && styles.foil,
                finish === "special" && styles.specialPrice,
              ]}
              numberOfLines={1}
            >
              {price != null ? formatUsd(price) : ""}
              {finish === "special" ? (
                <Text
                  style={styles.special}
                >{`${price != null ? "  " : ""}${finishLabel(finish, item.editionUuid)}`}</Text>
              ) : null}
            </Text>
          ) : null}
        </View>
        <Stepper
          value={item.quantity}
          onMinus={() => decrement(item)}
          onPlus={() => setQuantity(item.key, item.quantity + 1)}
        />
      </Pressable>
    );
  };

  // A ScrollView (not FlatList) so native tabs and the large title handle insets and scroll edges.
  return (
    <>
      <Stack.Screen
        options={{
          headerSearchBarOptions: {
            placeholder: tr("搜尋卡名", "Search card name"),
            autoCapitalize: "none",
            hideWhenScrolling: false,
            onChangeText: (e) => setQuery(e.nativeEvent.text),
          },
        }}
      />
      <ScrollView
        style={styles.fill}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
      >
        {items.length === 0 ? (
          <EmptyState
            title={tr("庫存是空的", "Your collection is empty")}
            body={tr(
              "到「掃描」分頁掃描卡片，或在卡片資料頁點「加入庫存」。",
              "Scan cards in the Scan tab, or tap \"Add to collection\" on a card's page.",
            )}
            action={
              <GoldButton
                label={tr("開始掃描", "Start scanning")}
                onPress={() => router.navigate("/")}
              />
            }
          />
        ) : (
          <>
            <View style={styles.hero}>
              <Text style={styles.heroEyebrow}>
                {tr("COLLECTION VALUE · 估計市值", "COLLECTION VALUE")}
              </Text>
              <Text
                style={styles.heroValue}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {formatUsd(value)}
              </Text>
              <Text style={styles.heroSub}>
                {tr(
                  `共 ${total} 張 · ${distinct} 種卡片`,
                  `${formatNumber(total)} ${plural(total, "card", "cards")} · ${formatNumber(distinct)} different`,
                )}
              </Text>
              {/* Mailed to the account's address, so only shown when signed in. */}
              {session ? (
                <View style={styles.heroActions}>
                  <PillButton
                    label={mailing ? tr("寄送中…", "Sending…") : tr("✉︎ 寄 Excel 到信箱", "✉︎ Email as Excel")}
                    accessibilityLabel={tr("把庫存與願望清單寄成 Excel 檔", "Email your collection and wishlist as an Excel file")}
                    done={mailing}
                    onPress={mailExcel}
                  />
                </View>
              ) : null}
            </View>

            <FinishTabs
              counts={
                Object.fromEntries(
                  groups.map((g) => [g.key, countOf(g.items)]),
                ) as Record<Finish, number>
              }
              current={current.key}
              onPick={setPicked}
            />

            {current.items.length > 0 ? (
              <>
                <SectionLabel
                  right={
                    <Text style={styles.groupValue}>
                      {formatUsd(valueOf(current.items))}
                    </Text>
                  }
                >
                  {tr(
                    `${current.label} · ${countOf(current.items)} 張`,
                    `${current.label} · ${formatNumber(countOf(current.items))} ${plural(countOf(current.items), "card", "cards")}`,
                  )}
                </SectionLabel>
                {current.items.map(renderItem)}
              </>
            ) : (
              <Text style={styles.groupEmpty}>
                {query ? tr(`找不到「${query}」`, `No matches for "${query}"`) : current.empty}
              </Text>
            )}

            <Text style={styles.footnote}>
              {tr(
                `市值以 TCGplayer 市價估算（美元；閃卡、特殊閃各用自己的價格），資料日期 ${new Date(pricesAt).toLocaleDateString("zh-TW")}。`,
                `Value estimated from TCGplayer market prices (USD; foils and special foils use their own prices), as of ${formatDate(new Date(pricesAt))}.`,
              )}
              {unpriced
                ? tr(
                    `有 ${unpriced} 個版本查不到價格，未計入。`,
                    ` ${unpriced} ${plural(unpriced, "edition has", "editions have")} no price and ${plural(unpriced, "isn't", "aren't")} counted.`,
                  )
                : ""}
            </Text>
          </>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 10, paddingBottom: 32 },
  hero: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    backgroundImage:
      "linear-gradient(150deg, rgba(233,203,131,0.20) 0%, rgba(233,203,131,0.04) 45%, rgba(20,19,23,0) 100%)",
    paddingVertical: 18,
    paddingHorizontal: 18,
    marginBottom: 6,
    gap: 4,
  },
  heroEyebrow: {
    color: colors.gold,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 2,
  },
  heroValue: {
    color: colors.goldLight,
    fontFamily: fonts.display,
    fontSize: 36,
    fontVariant: ["tabular-nums"],
  },
  heroSub: { color: colors.textMuted, fontSize: 13 },
  heroActions: { flexDirection: "row", marginTop: 10 },
  groupEmpty: {
    color: colors.textMuted,
    fontSize: 14,
    textAlign: "center",
    marginVertical: 32,
  },
  row: {
    ...surface,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    backgroundImage: gradients.surfaceSheen,
  },
  pressed: { opacity: 0.8 },
  rowText: { flex: 1, gap: 3 },
  name: { color: colors.text, fontSize: 16, fontWeight: "600" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  muted: { color: colors.textMuted, fontSize: 13 },
  price: {
    color: colors.price,
    fontSize: 13,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  foil: { color: colors.foil },
  specialPrice: { color: colors.special },
  special: { color: colors.special, fontSize: 12, fontWeight: "700" },
  groupValue: {
    color: colors.price,
    fontSize: 13,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  footnote: {
    color: colors.textFaint,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 8,
    marginHorizontal: 4,
  },
});
