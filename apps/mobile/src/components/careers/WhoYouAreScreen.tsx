import { Ionicons } from "@expo/vector-icons";
import { describeSilks, REGION_LABEL, type Region, type SilksSpec, silksHex } from "@stable/sim";
import { memo, useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  applyChange,
  BODY_DESIGNS,
  BODY_LABEL,
  CAP_DESIGNS,
  CAP_LABEL,
  type ColourSlot,
  DEFAULT_SILKS,
  makeMine,
  ownerOf,
  PART_SLOTS,
  randomSilks,
  readableSeed,
  SILKS_COLOURS,
  type SilksPart,
  SLEEVE_DESIGNS,
  SLEEVE_LABEL,
  slotColour,
  slotsFor,
  suggestStableName,
} from "../../lib/silks-picker";
import { useWorldStore } from "../../state/world-store";
import {
  Button,
  Caption,
  colors,
  DisplayText,
  Label,
  OptionPill,
  Pane,
  Screen,
  Swatch,
  shadow,
  TextField,
  tapTarget,
  type,
} from "../../ui";
import { Silks } from "../Silks";

const REGIONS: Region[] = ["newmarket", "north", "south", "midlands"];

/**
 * Who you are, 1 of 2 (DESIGN.md §14 "New career flow"): name, stable,
 * region, the silks picker with a live preview and the racecard text, the
 * seed under Advanced, and Start · build the world.
 */
export function WhoYouAreScreen({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const newCareer = useWorldStore((s) => s.newCareer);
  const prepareDraft = useWorldStore((s) => s.prepareDraft);
  const taken = useWorldStore((s) => s.draftTakenSilks);
  const draftSeed = useWorldStore((s) => s.draft?.seed ?? null);
  const remembered = useWorldStore((s) => s.lastRegistration);

  const [name, setName] = useState(remembered?.name ?? "");
  const [stable, setStable] = useState(remembered?.stable_name ?? "");
  const [stableEdited, setStableEdited] = useState(remembered !== null);
  const [region, setRegion] = useState<Region>(remembered?.region ?? "newmarket");
  const [silks, setSilks] = useState<SilksSpec>(remembered?.silks ?? DEFAULT_SILKS);
  const [seed, setSeed] = useState(
    () => remembered?.seed ?? readableSeed(Math.random(), Math.random()),
  );
  const [advanced, setAdvanced] = useState(false);
  const [part, setPart] = useState<SilksPart>("body");
  const [slot, setSlot] = useState<ColourSlot>("body_colour");

  // The world is built as soon as the seed is known, so the picker can say whose colours these are
  // and Start has nothing left to wait for.
  useEffect(() => {
    const t = setTimeout(() => prepareDraft(seed), 400);
    return () => clearTimeout(t);
  }, [seed, prepareDraft]);

  const onName = (value: string) => {
    setName(value);
    if (!stableEdited) setStable(suggestStableName(value));
  };
  const onStable = (value: string) => {
    setStable(value);
    setStableEdited(value.trim().length > 0);
  };
  const change = useCallback((patch: Partial<SilksSpec>) => {
    setSilks((s) => applyChange(s, patch));
  }, []);

  const text = describeSilks(silks);
  // Pattern is offered once the part has one; a plain part falls back to its main colour.
  const slots = slotsFor(silks, part);
  const shownSlot = slots.some(([k]) => k === slot) ? slot : (slots[0]?.[0] ?? "body_colour");
  const clash = draftSeed === seed && taken ? ownerOf(silks, taken) : null;

  return (
    <Screen>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={onBack}
          hitSlop={8}
          style={styles.back}
        >
          <Ionicons name="chevron-back" size={24} color={colors.label} />
        </Pressable>
        <View>
          <DisplayText
            size={13}
            weight={700}
            uppercase
            tracking={0.12}
            color={colors.accent}
            style={shadow.text}
          >
            New career · 1 of 2 · then the sales
          </DisplayText>
          <DisplayText
            size={type.screenTitleLong}
            weight={800}
            uppercase
            tracking={0.01}
            style={shadow.text}
          >
            Who you are
          </DisplayText>
        </View>
      </View>

      <Pane padding={14} contentStyle={styles.form}>
        <TextField
          label="Your name"
          value={name}
          onChangeText={onName}
          placeholder="Mark Knight"
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={40}
          returnKeyType="next"
        />
        <TextField
          label="Stable"
          value={stable}
          onChangeText={onStable}
          placeholder="Knight Lodge"
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={40}
          returnKeyType="done"
        />
        <View>
          <Label>Region</Label>
          <View style={styles.pills}>
            {REGIONS.map((r) => (
              <OptionPill
                key={r}
                label={REGION_LABEL[r]}
                selected={region === r}
                onPress={() => setRegion(r)}
              />
            ))}
          </View>
          <Caption style={styles.note}>
            Sets your local tracks and travel costs. Nothing else.
          </Caption>
        </View>
      </Pane>

      {/* The silks designer (5 Dec 2026): one preview, a part at a time, its patterns drawn. */}
      <Pane padding={14} contentStyle={styles.form}>
        <View style={styles.previewRow}>
          <Silks spec={silks} size={84} label="Your silks" />
          <View style={styles.previewText}>
            <Label>Your silks</Label>
            <DisplayText size={20} weight={700} style={styles.racecard}>
              {text}
            </DisplayText>
            <Caption>Registered to you. They ride on any horse you own.</Caption>
          </View>
        </View>
        <Button
          label="Surprise me"
          variant="secondary"
          height={40}
          onPress={() => setSilks(randomSilks(String(Math.random()), taken))}
        />
        {clash ? (
          <View style={styles.clash}>
            <Caption color={colors.warn} style={styles.clashText}>
              {clash} already races in these.
            </Caption>
            <Pressable
              accessibilityRole="button"
              onPress={() => setSilks((s) => (taken ? makeMine(s, taken) : s))}
              hitSlop={8}
            >
              <DisplayText size={14} weight={700} color={colors.accent} uppercase tracking={0.04}>
                Make them mine anyway ›
              </DisplayText>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.parts}>
          {(["body", "sleeves", "cap"] as const).map((p) => (
            <OptionPill
              key={p}
              label={PART_LABEL[p]}
              selected={part === p}
              onPress={() => {
                setPart(p);
                setSlot(PART_SLOTS[p][0]?.[0] ?? "body_colour");
              }}
            />
          ))}
        </View>

        <View>
          <Label>Pattern</Label>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.patterns}
          >
            {patternsFor(part).map(([key, label, patch]) => (
              <PatternChoice
                key={key}
                label={label}
                spec={applyChange(silks, patch)}
                selected={silks[part] === key}
                onPress={() => change(patch)}
              />
            ))}
          </ScrollView>
        </View>

        <View>
          <View style={styles.slotRow}>
            <Label>Colour</Label>
            {slots.length > 1
              ? slots.map(([k, l]) => (
                  <SlotChoice
                    key={k}
                    label={l}
                    hex={silksHex(slotColour(silks, k))}
                    selected={shownSlot === k}
                    onPress={() => setSlot(k)}
                  />
                ))
              : null}
          </View>
          <View style={styles.swatches}>
            {SILKS_COLOURS.map((c) => (
              <Swatch
                key={c.name}
                hex={silksHex(c.name)}
                name={c.name}
                selected={slotColour(silks, shownSlot) === c.name}
                onPress={() => change({ [shownSlot]: c.name } as Partial<SilksSpec>)}
              />
            ))}
          </View>
        </View>
      </Pane>

      <View style={styles.advancedRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: advanced }}
          onPress={() => setAdvanced((a) => !a)}
          hitSlop={8}
          style={styles.advancedToggle}
        >
          <Caption color={colors.faint}>Advanced · seed </Caption>
          <DisplayText size={13} weight={700} color={colors.muted} tracking={0}>
            {seed}
          </DisplayText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setSeed(readableSeed(Math.random(), Math.random()))}
          hitSlop={8}
        >
          <Caption color={colors.faint}>Randomise</Caption>
        </Pressable>
      </View>
      {advanced ? (
        <Pane padding={14} contentStyle={styles.form}>
          <TextField
            label="Seed"
            value={seed}
            onChangeText={setSeed}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={32}
          />
          <Caption>The same seed always builds the same world. 42 is the test world.</Caption>
        </Pane>
      ) : null}

      <View style={[styles.start, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        <Button
          label="Start · build the world"
          height={52}
          disabled={seed.trim().length === 0}
          onPress={() =>
            void newCareer({ name, stable_name: stable, region, silks, seed: seed.trim() })
          }
        />
        <Caption align="center" color={colors.faint}>
          A few seconds. 3,000 horses, 64 yards, a season of racing.
        </Caption>
      </View>
    </Screen>
  );
}

const PART_LABEL: Record<SilksPart, string> = { body: "Body", sleeves: "Sleeves", cap: "Cap" };

/** A part's patterns, each as the change it makes. */
function patternsFor(part: SilksPart): Array<readonly [string, string, Partial<SilksSpec>]> {
  if (part === "body") return BODY_DESIGNS.map((d) => [d, BODY_LABEL[d], { body: d }] as const);
  if (part === "sleeves")
    return SLEEVE_DESIGNS.map((d) => [d, SLEEVE_LABEL[d], { sleeves: d }] as const);
  return CAP_DESIGNS.map((d) => [d, CAP_LABEL[d], { cap: d }] as const);
}

/** A pattern shown as it would look on these silks. */
const PatternChoice = memo(function PatternChoice({
  label,
  spec,
  selected,
  onPress,
}: {
  label: string;
  spec: SilksSpec;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.pattern, selected && styles.patternOn]}
    >
      <Silks spec={spec} size={46} label={label} />
      <Caption color={selected ? colors.text : colors.muted} numberOfLines={1}>
        {label}
      </Caption>
    </Pressable>
  );
});

/** Which of a part's colours the swatches set: the main colour or the pattern's. */
function SlotChoice({
  label,
  hex,
  selected,
  onPress,
}: {
  label: string;
  hex: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} colour`}
      accessibilityState={{ selected }}
      onPress={onPress}
      hitSlop={6}
      style={[styles.slot, selected && styles.slotOn]}
    >
      <View style={[styles.slotDot, { backgroundColor: hex }]} />
      <Caption color={selected ? colors.text : colors.muted}>{label}</Caption>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 4 },
  back: {
    width: tapTarget,
    height: tapTarget,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -12,
  },
  form: { gap: 10 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  swatches: { flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: 6 },
  parts: { flexDirection: "row", gap: 6 },
  patterns: { flexDirection: "row", gap: 8, marginTop: 6 },
  pattern: {
    width: 68,
    alignItems: "center",
    gap: 4,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "transparent",
  },
  patternOn: { borderColor: colors.accent, backgroundColor: "rgba(0,0,0,0.25)" },
  slotRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  slot: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  slotOn: { borderColor: colors.accent },
  slotDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
  },
  note: { marginTop: 6 },
  previewRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  previewText: { flex: 1, minWidth: 0, gap: 2 },
  racecard: { lineHeight: 22 },
  clash: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "rgba(224,163,59,0.10)",
  },
  clashText: { flex: 1 },
  advancedRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  advancedToggle: { flexDirection: "row", alignItems: "baseline" },
  start: { gap: 8, marginTop: 4 },
});
