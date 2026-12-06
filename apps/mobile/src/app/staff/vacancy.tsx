import { Ionicons } from "@expo/vector-icons";
import {
  bandsOf,
  HIRING,
  otherAssistants,
  ourAssistant,
  TIER_NAME,
  visibleApplicants,
} from "@stable/sim";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";
import { PlayerHeader } from "../../components/PlayerHeader";
import { formatMoney, formatShortDate } from "../../lib/format";
import { starsWords } from "../../lib/staff";
import { showToast } from "../../state/toast-store";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  ListRow,
  OptionPill,
  Pane,
  Screen,
  SectionHeader,
  shadow,
  space,
  type,
} from "../../ui";

const QUALITY_WORDS = ["fewer good ones", "a fair field", "better applicants", "the pick of them"];

/**
 * The assistant's vacancy (DESIGN.md §9 "The staff page, hiring…"; brief 6.8 part B, 5 Dec
 * 2026): advertise at a wage, see who has written in, approach another yard's assistant, close
 * the advert.
 */
export default function VacancyScreen() {
  const router = useRouter();
  const world = useWorldStore((s) => s.world);
  const openVacancy = useWorldStore((s) => s.openVacancy);
  const closeVacancy = useWorldStore((s) => s.closeVacancy);
  const approach = useWorldStore((s) => s.approachAssistant);
  const [wageIdx, setWageIdx] = useState(1);
  const [showOthers, setShowOthers] = useState(false);
  const others = useMemo(
    () => (world?.player?.vacancy && showOthers ? otherAssistants(world) : []),
    [world, showOthers],
  );
  if (!world?.player) return null;
  const vacancy = world.player.vacancy;
  const close = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/office"));
  const current = ourAssistant(world);
  const applicants = visibleApplicants(world);
  const pending = new Set(world.player.applicants.map((a) => a.person_id));

  return (
    <Screen header={<PlayerHeader />} topInset={false}>
      <Pressable accessibilityRole="button" onPress={close} style={styles.back} hitSlop={8}>
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Caption color={colors.accent}>Back</Caption>
      </Pressable>
      <DisplayText size={type.screenTitle} weight={800} uppercase style={shadow.text}>
        Assistant trainer
      </DisplayText>

      {!vacancy ? (
        <>
          <Pane paddingHorizontal={14} paddingVertical={12} contentStyle={styles.gap}>
            <BodyText>
              {current
                ? `${current.first_name} ${current.last_name} has the job now. Hiring someone new lets ${current.first_name} go on a month's notice.`
                : "The head lad is standing in. An assistant trainer runs the horses left in their hands, reads them, and advises on races and riders; a good one is worth winners."}
            </BodyText>
            <Caption>
              Applicants write in over the next week; the advert runs for a fortnight. A better
              wage, and a bigger name ({TIER_NAME[world.player.tier]} now), bring better people.
            </Caption>
          </Pane>
          <SectionHeader title="Advertise at" />
          <Pane paddingHorizontal={14} paddingVertical={12} contentStyle={styles.gap}>
            <View style={styles.pills}>
              {HIRING.wages.map((w, i) => (
                <OptionPill
                  key={w}
                  label={formatMoney(w)}
                  selected={i === wageIdx}
                  onPress={() => setWageIdx(i)}
                />
              ))}
            </View>
            <Caption>
              A month: {QUALITY_WORDS[wageIdx]}. You agree the actual wage with whoever you hire.
            </Caption>
            <Button
              label="Advertise"
              height={42}
              onPress={() => {
                openVacancy(HIRING.wages[wageIdx] ?? 3200);
                showToast("Advertised", "Applicants will write in this week");
              }}
            />
          </Pane>
        </>
      ) : (
        <>
          <Caption style={shadow.text}>
            Advertised at {formatMoney(vacancy.wage)} a month · closes{" "}
            {formatShortDate(vacancy.closes_on)}
          </Caption>
          <SectionHeader title="Applicants" />
          <Pane>
            {applicants.length === 0 ? (
              <ListRow title="Nobody yet" subtitle="Letters come in over the week" last />
            ) : (
              applicants.map((a, i) => {
                const p = world.people.find((x) => x.id === a.person_id);
                if (!p || p.role !== "staff") return null;
                const bands = bandsOf(p, a.read);
                const stars = bands
                  .map((b) => `${b.label[0]} ${starsWords(b.starsLo, b.starsHi)}`)
                  .join(" · ");
                return (
                  <ListRow
                    key={a.person_id}
                    title={`${p.first_name} ${p.last_name}${a.status === "countered" ? " · their terms" : ""}`}
                    subtitle={`${stars} · expects ${formatMoney(a.expects)}${a.asked.length > 0 ? ` · ${a.asked.length} asked` : ""}`}
                    chevron
                    onPress={() =>
                      router.push({ pathname: "/staff/[id]", params: { id: a.person_id } })
                    }
                    last={i === applicants.length - 1}
                  />
                );
              })
            )}
          </Pane>

          <SectionHeader title="Other yards' assistants" />
          {!showOthers ? (
            <Button
              label="Look at other yards' assistants"
              variant="secondary"
              height={40}
              onPress={() => setShowOthers(true)}
            />
          ) : (
            <>
              <Caption>
                An approach costs you with their trainer, whether or not they come. They'll want a
                fifth more than they earn.
              </Caption>
              <Pane>
                {others.map((o, i) => {
                  const bands = bandsOf(o.person, o.read);
                  const stars = bands
                    .map((b) => `${b.label[0]} ${starsWords(b.starsLo, b.starsHi)}`)
                    .join(" · ");
                  const asked = pending.has(o.person.id);
                  return (
                    <ListRow
                      key={o.person.id}
                      title={`${o.person.first_name} ${o.person.last_name} · ${o.stable}`}
                      subtitle={`${stars} · on ${formatMoney(o.wage)}`}
                      right={
                        asked ? (
                          <Caption>approached</Caption>
                        ) : (
                          <Caption color={colors.accent}>Approach</Caption>
                        )
                      }
                      onPress={
                        asked
                          ? undefined
                          : () =>
                              Alert.alert(
                                `Approach ${o.person.first_name} ${o.person.last_name}?`,
                                `${o.trainer || "Their trainer"} won't like it. ${o.person.first_name} replies tomorrow.`,
                                [
                                  { text: "Not now", style: "cancel" },
                                  {
                                    text: "Approach",
                                    onPress: () => {
                                      approach(o.person.id);
                                      showToast("Approached", o.person.last_name);
                                    },
                                  },
                                ],
                              )
                      }
                      last={i === others.length - 1}
                    />
                  );
                })}
              </Pane>
            </>
          )}
          <Button
            label="Take the advert down"
            variant="secondary"
            height={40}
            onPress={() =>
              Alert.alert("Close the vacancy?", "Anyone not hired withdraws.", [
                { text: "Keep it open", style: "cancel" },
                {
                  text: "Close it",
                  style: "destructive",
                  onPress: () => closeVacancy(),
                },
              ])
            }
          />
        </>
      )}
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
  gap: { gap: 8 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
});
