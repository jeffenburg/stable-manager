import {
  confidenceDots,
  describeGoing,
  describeTrip,
  type Horse,
  type Stable,
  staffOpinion,
  type World,
} from "@stable/sim";
import { StyleSheet, View } from "react-native";
import { formatMoney } from "../../lib/format";
import { attributeRows, describeSurfaces, rangeText, STYLE_LABEL } from "../../lib/perceived";
import { usePrefsStore } from "../../state/prefs-store";
import {
  AttributeTable,
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Label,
  lines,
  Pane,
  StatBar,
  type,
} from "../../ui";
import { ConfidenceDots } from "./ConfidenceDots";

/** PROFILE: perceived attributes, confidence, and trip / going / surface / style in words. */
export function ProfileTab({ horse }: { horse: Horse }) {
  const showRanges = usePrefsStore((s) => s.showRanges);
  const p = horse.perceived_attributes;
  return (
    <>
      <AttributeTable
        items={attributeRows(p).map((row) => ({
          label: row.label,
          value: Math.round(row.estimate.mean),
          range: showRanges ? rangeText(row.estimate) : undefined,
        }))}
      />
      <ConfidenceDots value={confidenceDots(p)} />
      <Pane paddingVertical={10} paddingHorizontal={14} contentStyle={styles.grid}>
        <Fact label="Trip" value={describeTrip(p)} />
        <Fact label="Going" value={describeGoing(p)} />
        <Fact label="Surface" value={describeSurfaces(p)} />
        <Fact label="Style" value={STYLE_LABEL[horse.running_style]} />
      </Pane>
    </>
  );
}

/** FORM: no runs yet; the row layout is in place for results. */
export function FormTab() {
  return (
    <>
      <Pane paddingVertical={4} paddingHorizontal={12}>
        <View style={styles.formRow}>
          <View style={styles.placing}>
            <DisplayText size={type.numberMd} weight={800} color={colors.faint}>
              —
            </DisplayText>
          </View>
          <View style={styles.flex}>
            <BodyText size={type.row} weight={600} color={colors.muted}>
              No runs yet
            </BodyText>
            <Caption>Date · going · price · distance beaten and comment will appear here.</Caption>
          </View>
        </View>
      </Pane>
      <Pane paddingVertical={10} paddingHorizontal={14} contentStyle={styles.spread}>
        <Fact label="Best" value="—" />
        <Fact label="Mark trend" value="—" />
        <Fact label="Next" value="—" />
      </Pane>
    </>
  );
}

/** TRAINING: the four dynamic states and the regime (not settable yet). */
export function TrainingTab({ horse }: { horse: Horse }) {
  const s = horse.state;
  return (
    <>
      <Pane padding={14} contentStyle={styles.bars}>
        <View style={styles.barCell}>
          <StatBar label="Fitness" value={Math.round(s.fitness)} />
        </View>
        <View style={styles.barCell}>
          <StatBar
            label="Fatigue"
            value={Math.round(s.fatigue)}
            color={s.fatigue >= 70 ? colors.bad : s.fatigue >= 40 ? colors.warn : colors.good}
          />
        </View>
        <View style={styles.barCell}>
          <StatBar
            label="Freshness"
            value={Math.round(s.freshness)}
            color={s.freshness < 40 ? colors.warn : colors.good}
          />
        </View>
        <View style={styles.barCell}>
          <StatBar
            label="Wellbeing"
            value={Math.round(s.condition)}
            color={s.condition < 60 ? colors.warn : colors.good}
          />
        </View>
      </Pane>
      <Pane paddingVertical={10} paddingHorizontal={14} contentStyle={{ gap: 8 }}>
        <KeyValue label="This week" value="Routine canters" />
        <KeyValue label="Next gallop" value="—" />
        <KeyValue label="Last report" value="No work reports yet" small />
        <Button label="Set regime" disabled height={44} />
      </Pane>
    </>
  );
}

/** STAFF: the assistant trainer's and head lad's opinions, from perceived attributes only. */
export function StaffTab({ horse, world, stable }: { horse: Horse; world: World; stable: Stable }) {
  const opinion = staffOpinion(horse.perceived_attributes, horse.sex);
  const staff = world.people.filter((p) => p.role === "staff" && p.stable_id === stable.id);
  const assistant = staff.find(
    (p) => p.role === "staff" && p.attributes.staff_role === "assistant_trainer",
  );
  const headLad = staff.find((p) => p.role === "staff" && p.attributes.staff_role === "head_lad");
  const name = (person: { first_name: string; last_name: string } | undefined, fallback: string) =>
    person ? `${person.first_name} ${person.last_name}` : fallback;
  return (
    <>
      <Quote
        text={opinion.assistant}
        who={`${name(assistant, "No assistant trainer")}${assistant ? ", assistant trainer" : " — the trainer's own view"}`}
        accent
      />
      <Quote text={opinion.headLad} who={`${name(headLad, "Head lad")}, head lad`} />
    </>
  );
}

/** FINANCE: fees, prize money and value for this horse. */
export function FinanceTab({ horse, stable }: { horse: Horse; stable: Stable }) {
  return (
    <>
      <Pane paddingVertical={6} paddingHorizontal={14}>
        <KeyValue label="Training fee" value={`${formatMoney(stable.fee_per_day)} / day`} divider />
        <KeyValue label="Owner balance" value="Paid to date" tone={colors.good} divider />
        <KeyValue label="Prize money won" value={formatMoney(0)} divider />
        <KeyValue label="Our 10%" value={formatMoney(0)} divider />
        <KeyValue label="Market value" value={formatMoney(horse.value)} />
      </Pane>
      <Button label="List for sale" variant="secondary" disabled height={44} />
    </>
  );
}

// ---------------------------------------------------------------------------

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Label>{label}</Label>
      <DisplayText size={19} weight={700}>
        {value}
      </DisplayText>
    </View>
  );
}

function KeyValue({
  label,
  value,
  tone,
  small = false,
  divider = false,
}: {
  label: string;
  value: string;
  tone?: string;
  small?: boolean;
  divider?: boolean;
}) {
  return (
    <View style={[styles.kv, divider && styles.kvDivider]}>
      <BodyText size={type.row} color={colors.label}>
        {label}
      </BodyText>
      {small ? (
        <BodyText size={12} color={colors.textSoft}>
          {value}
        </BodyText>
      ) : (
        <DisplayText size={19} weight={700} color={tone}>
          {value}
        </DisplayText>
      )}
    </View>
  );
}

function Quote({ text, who, accent = false }: { text: string; who: string; accent?: boolean }) {
  return (
    <Pane padding={14} leftBorder={accent ? colors.accent : undefined}>
      <BodyText italic>"{text}"</BodyText>
      <Caption style={{ marginTop: 4 }}>{who}</Caption>
    </Pane>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 8, columnGap: 22 },
  fact: { width: "45%", gap: 1 },
  spread: { flexDirection: "row", justifyContent: "space-between" },
  bars: { flexDirection: "row", flexWrap: "wrap", rowGap: 12, columnGap: 18 },
  barCell: { width: "45%" },
  formRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9 },
  placing: {
    width: 30,
    height: 30,
    borderRadius: 6,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  flex: { flex: 1, minWidth: 0 },
  kv: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
  },
  kvDivider: { borderBottomWidth: 1, borderBottomColor: lines.row },
});
