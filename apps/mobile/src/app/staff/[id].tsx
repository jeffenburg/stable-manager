import { Ionicons } from "@expo/vector-icons";
import {
  ageOf,
  applicantOf,
  bandsOf,
  type JobAnswer,
  MOOD_WORDS,
  moodOf,
  ourAssistant,
  QUESTIONS,
  STAFF_ROLE_LABEL,
  type Staff,
  type StaffBand,
  staffAbout,
  staffRead,
  VOICE_WORD,
  voiceOf,
  voiceWord,
} from "@stable/sim";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";
import { PlayerHeader } from "../../components/PlayerHeader";
import { formatMoney } from "../../lib/format";
import { formatMonthYear, offerWages, starsWords } from "../../lib/staff";
import { showToast } from "../../state/toast-store";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Label,
  OptionPill,
  Pane,
  Screen,
  SectionHeader,
  StarRating,
  shadow,
  space,
  type,
} from "../../ui";

/** The bands as rows of stars: solid to the low end of the read, ghosted to the high end. */
function Bands({ bands }: { bands: StaffBand[] }) {
  return (
    <>
      {bands.map((b) => (
        <View key={b.key} style={styles.starRow}>
          <Caption style={styles.flex}>{b.label}</Caption>
          <Caption>{starsWords(b.starsLo, b.starsHi)}</Caption>
          <StarRating value={b.starsLo} upTo={b.starsHi} size={14} label={b.label} />
        </View>
      ))}
    </>
  );
}

/**
 * A member of staff, or an applicant (DESIGN.md §9 "The staff page, hiring…"; brief 6.8 part B,
 * 5 Dec 2026). Ours: role, age, wage, contract, morale, the yard's read as bands of stars that
 * narrow as they work for us, the voice, a colleague's line, and for the assistant Let go. An
 * applicant: the CV (yards, years, the reference), the read as wide bands, the interview (three
 * of six questions) and the offer.
 */
export default function StaffScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const world = useWorldStore((s) => s.world);
  const askQuestion = useWorldStore((s) => s.askQuestion);
  const offerJob = useWorldStore((s) => s.offerJob);
  const acceptCounter = useWorldStore((s) => s.acceptStaffCounter);
  const rejectCounter = useWorldStore((s) => s.rejectStaffCounter);
  const fireAssistant = useWorldStore((s) => s.fireAssistant);
  const [wageIdx, setWageIdx] = useState(1);
  const [years, setYears] = useState(2);
  const [answer, setAnswer] = useState<JobAnswer | null>(null);
  const p = world?.people.find((x): x is Staff => x.id === id && x.role === "staff");
  const applicant = world && id ? applicantOf(world, id) : null;
  const ours = !!p && p.stable_id === world?.player_stable_id;
  const bands = useMemo(() => {
    if (!world || !p) return [];
    if (ours) return staffRead(world, p);
    return applicant ? bandsOf(p, applicant.read) : [];
  }, [world, p, ours, applicant]);
  if (!world || !p) return null;
  const close = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/office"));
  const age = ageOf(p, world.current_date);
  const role = STAFF_ROLE_LABEL[p.attributes.staff_role];
  const morale = Math.round(p.morale);
  const isAssistant = p.attributes.staff_role === "assistant_trainer";

  const header = (
    <>
      <Pressable accessibilityRole="button" onPress={close} style={styles.back} hitSlop={8}>
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Caption color={colors.accent}>Back</Caption>
      </Pressable>
      <DisplayText
        size={type.screenTitle}
        weight={800}
        uppercase
        style={shadow.text}
        numberOfLines={1}
      >
        {p.first_name} {p.last_name}
      </DisplayText>
    </>
  );

  if (ours) {
    const about = staffAbout(world, p);
    const voice = voiceWord(world, p);
    const notice = p.contract?.wage_per_month ?? 0;
    return (
      <Screen header={<PlayerHeader />} topInset={false}>
        {header}
        <Caption style={shadow.text}>
          {role}, {age}
          {voice ? ` · ${voice}` : ""}
        </Caption>
        <Pane paddingHorizontal={14} paddingVertical={12} contentStyle={styles.gap}>
          <View style={styles.facts}>
            <View>
              <Label>Wage</Label>
              <BodyText weight={700}>
                {p.contract ? `${formatMoney(p.contract.wage_per_month)} a month` : "None"}
              </BodyText>
            </View>
            <View>
              <Label>Contract to</Label>
              <BodyText weight={700}>
                {p.contract ? formatMonthYear(p.contract.ends) : "—"}
              </BodyText>
            </View>
            <View>
              <Label>Morale</Label>
              <BodyText weight={700}>
                {MOOD_WORDS[moodOf(morale)]} {morale}
              </BodyText>
            </View>
          </View>
        </Pane>
        <SectionHeader title="The yard's read" />
        <Pane paddingHorizontal={14} paddingVertical={12} contentStyle={styles.gap}>
          <Bands bands={bands} />
          <Caption>
            Solid stars are what we're sure of, faint ones what they might be. The gap closes the
            longer {p.first_name} works for us.
          </Caption>
        </Pane>
        {about.by ? (
          <Pane paddingHorizontal={14} paddingVertical={12} contentStyle={styles.gap}>
            <BodyText italic>"{about.line}"</BodyText>
            <Caption>
              {about.by.first_name} {about.by.last_name},{" "}
              {STAFF_ROLE_LABEL[about.by.attributes.staff_role].toLowerCase()}
            </Caption>
          </Pane>
        ) : null}
        {isAssistant ? (
          <Button
            label="Let go…"
            variant="secondary"
            height={40}
            onPress={() =>
              Alert.alert(
                `Let ${p.first_name} go?`,
                `${p.first_name} gets a month's notice (${formatMoney(notice)}). The yard's morale takes a knock, and the head lad stands in until you hire again.`,
                [
                  { text: "Keep", style: "cancel" },
                  {
                    text: "Let go",
                    style: "destructive",
                    onPress: () => {
                      fireAssistant();
                      showToast("Let go", `${p.first_name} ${p.last_name}`);
                      close();
                    },
                  },
                ],
              )
            }
          />
        ) : null}
        <View style={{ height: space[2] }} />
      </Screen>
    );
  }

  if (!applicant) {
    return (
      <Screen header={<PlayerHeader />} topInset={false}>
        {header}
        <Caption>
          {role}, {age}. No longer applying.
        </Caption>
      </Screen>
    );
  }

  const live = applicant.status === "waiting" || applicant.status === "countered";
  const wages = offerWages(applicant.expects);
  const wage = wages[wageIdx] ?? applicant.expects;
  const yards = applicant.cv.yards.map(
    (s) => world.stables.find((x) => x.id === s)?.name ?? "a yard",
  );
  const referee = world.people.find((x) => x.id === applicant.cv.referee);
  const asked = new Set(applicant.asked);
  const canAsk = live && applicant.asked.length < 3 && applicant.status === "waiting";
  const known = applicant.asked.length > 0;
  const current = ourAssistant(world);

  return (
    <Screen header={<PlayerHeader />} topInset={false}>
      {header}
      <Caption style={shadow.text}>
        {applicant.approached ? "Another yard's assistant" : "Applying for assistant trainer"},{" "}
        {age}
        {known ? ` · ${VOICE_WORD[voiceOf(p)]}` : ""}
      </Caption>

      <SectionHeader title="CV" />
      <Pane paddingHorizontal={14} paddingVertical={12} contentStyle={styles.gap}>
        <BodyText size={type.row}>
          {applicant.cv.years} years in racing · {yards.join(", ")}
        </BodyText>
        <Caption>Expects about {formatMoney(applicant.expects)} a month</Caption>
        <BodyText italic>"{applicant.cv.reference}"</BodyText>
        <Caption>
          {referee ? `${referee.first_name} ${referee.last_name}, ${yards[0] ?? ""}` : "A referee"}
        </Caption>
      </Pane>

      <SectionHeader title="What we know" />
      <Pane paddingHorizontal={14} paddingVertical={12} contentStyle={styles.gap}>
        <Bands bands={bands} />
        <Caption>Wide bands from a CV. Each interview question narrows one.</Caption>
      </Pane>

      <SectionHeader
        title="Interview"
        right={<Caption>{Math.max(0, 3 - applicant.asked.length)} questions left</Caption>}
      />
      <Pane paddingHorizontal={14} paddingVertical={12} contentStyle={styles.gap}>
        {applicant.asked.map((k, i) => (
          <View key={k} style={styles.qa}>
            <Label>{QUESTIONS.find((q) => q.key === k)?.text}</Label>
            <BodyText size={type.row}>"{applicant.answers[i]}"</BodyText>
          </View>
        ))}
        {canAsk
          ? QUESTIONS.filter((q) => !asked.has(q.key)).map((q) => (
              <Pressable
                key={q.key}
                accessibilityRole="button"
                onPress={() => askQuestion(applicant.person_id, q.key)}
                style={styles.question}
              >
                <Caption color={colors.accent} style={styles.flex}>
                  {q.text}
                </Caption>
                <Ionicons name="chatbubble-ellipses-outline" size={15} color={colors.accent} />
              </Pressable>
            ))
          : null}
      </Pane>

      {applicant.status === "countered" && applicant.counter ? (
        <>
          <SectionHeader title="Their terms" />
          <Pane paddingHorizontal={14} paddingVertical={12} contentStyle={styles.gap}>
            {answer ? <BodyText italic>"{answer.line}"</BodyText> : null}
            <BodyText weight={700}>
              {formatMoney(applicant.counter.wage)} a month,{" "}
              {applicant.counter.years === 1 ? "one year" : `${applicant.counter.years} years`}
            </BodyText>
            <View style={styles.buttons}>
              <Button
                label="Walk away"
                variant="secondary"
                flex
                height={40}
                onPress={() => {
                  rejectCounter(applicant.person_id);
                  setAnswer(null);
                  showToast("Walked away", p.first_name);
                }}
              />
              <Button
                label="Agree"
                flex
                height={40}
                onPress={() => {
                  acceptCounter(applicant.person_id);
                  showToast("Hired", `${p.first_name} ${p.last_name}`);
                  router.replace({ pathname: "/staff/[id]", params: { id: p.id } });
                }}
              />
            </View>
          </Pane>
        </>
      ) : null}

      {applicant.status === "waiting" ? (
        <>
          <SectionHeader title="Offer" />
          <Pane paddingHorizontal={14} paddingVertical={12} contentStyle={styles.gap}>
            <Label>Wage a month</Label>
            <View style={styles.pills}>
              {wages.map((w, i) => (
                <OptionPill
                  key={w}
                  label={formatMoney(w)}
                  selected={i === wageIdx}
                  onPress={() => setWageIdx(i)}
                />
              ))}
            </View>
            <Label>Contract</Label>
            <View style={styles.pills}>
              {[1, 2].map((y) => (
                <OptionPill
                  key={y}
                  label={y === 1 ? "One year" : "Two years"}
                  selected={y === years}
                  onPress={() => setYears(y)}
                />
              ))}
            </View>
            {answer?.kind === "declined" ? <BodyText italic>"{answer.line}"</BodyText> : null}
            <Button
              label={`Offer ${formatMoney(wage)} a month`}
              height={42}
              onPress={() => {
                const r = offerJob(applicant.person_id, wage, years);
                setAnswer(r);
                if (r?.kind === "accepted") {
                  showToast("Hired", `${p.first_name} ${p.last_name}`);
                  Alert.alert(`${p.first_name} says yes`, `"${r.line}"`);
                  router.replace({ pathname: "/staff/[id]", params: { id: p.id } });
                }
              }}
            />
            <Caption>
              One offer, and they may come back once with their own terms. Hiring closes the vacancy
              {current ? ` and lets ${current.first_name} go on a month's notice` : ""}.
            </Caption>
          </Pane>
        </>
      ) : null}
      {!live ? (
        <Pane paddingHorizontal={14} paddingVertical={12} contentStyle={styles.gap}>
          {answer ? <BodyText italic>"{answer.line}"</BodyText> : null}
          <Caption>
            {applicant.status === "hired" ? "Hired." : `${p.first_name} is no longer applying.`}
          </Caption>
        </Pane>
      ) : null}
      <View style={{ height: space[2] }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    alignSelf: "flex-start",
    paddingTop: 4,
  },
  flex: { flex: 1, minWidth: 0 },
  gap: { gap: 8 },
  facts: { flexDirection: "row", justifyContent: "space-between" },
  starRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  qa: { gap: 2, paddingBottom: 4 },
  question: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
  },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  buttons: { flexDirection: "row", gap: 8 },
});
