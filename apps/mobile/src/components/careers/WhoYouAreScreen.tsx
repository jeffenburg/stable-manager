import { Ionicons } from "@expo/vector-icons";
import {
  describeSilks,
  REGION_LABEL,
  type Region,
  type SilksColour,
  type SilksSpec,
  silksHex,
} from "@stable/sim";
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  applyChange,
  BODY_DESIGNS,
  BODY_LABEL,
  CAP_DESIGNS,
  CAP_LABEL,
  DEFAULT_SILKS,
  makeMine,
  ownerOf,
  readableSeed,
  SILKS_COLOURS,
  SLEEVE_DESIGNS,
  SLEEVE_LABEL,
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

      <Pane padding={14} contentStyle={styles.form}>
        <View style={styles.previewRow}>
          <Silks spec={silks} size={64} label="Your silks" />
          <View style={styles.previewText}>
            <Label>Your silks</Label>
            <DisplayText size={20} weight={700} style={styles.racecard}>
              {text}
            </DisplayText>
            <Caption>Registered to you. They ride on any horse you own.</Caption>
          </View>
        </View>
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

        <View>
          <Label>Body</Label>
          <View style={styles.pills}>
            {BODY_DESIGNS.map((d) => (
              <OptionPill
                key={d}
                label={BODY_LABEL[d]}
                selected={silks.body === d}
                onPress={() => change({ body: d })}
              />
            ))}
          </View>
        </View>
        <ColourRow
          label="Colour"
          value={silks.body_colour}
          onPick={(c) => change({ body_colour: c })}
        />
        <ColourRow
          label="Second colour"
          value={silks.body_colour_2}
          onPick={(c) => change({ body_colour_2: c })}
        />
        <View>
          <Label>Sleeves</Label>
          <View style={styles.pills}>
            {SLEEVE_DESIGNS.map((d) => (
              <OptionPill
                key={d}
                label={SLEEVE_LABEL[d]}
                selected={silks.sleeves === d}
                onPress={() => change({ sleeves: d })}
              />
            ))}
          </View>
        </View>
        <ColourRow
          label="Sleeve colour"
          value={silks.sleeve_colour}
          onPick={(c) => change({ sleeve_colour: c })}
        />
        <View>
          <Label>Cap</Label>
          <View style={styles.pills}>
            {CAP_DESIGNS.map((d) => (
              <OptionPill
                key={d}
                label={CAP_LABEL[d]}
                selected={silks.cap === d}
                onPress={() => change({ cap: d })}
              />
            ))}
          </View>
        </View>
        <ColourRow
          label="Cap colour"
          value={silks.cap_colour}
          onPick={(c) => change({ cap_colour: c })}
        />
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

const ColourRow = ({
  label,
  value,
  onPick,
}: {
  label: string;
  value: SilksColour;
  onPick: (c: SilksColour) => void;
}) => (
  <View>
    <Label>{label}</Label>
    <View style={styles.swatches}>
      {SILKS_COLOURS.map((c) => (
        <Swatch
          key={c.name}
          hex={silksHex(c.name)}
          name={c.name}
          selected={value === c.name}
          onPress={() => onPick(c.name)}
        />
      ))}
    </View>
  </View>
);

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
  swatches: { flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: 4 },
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
