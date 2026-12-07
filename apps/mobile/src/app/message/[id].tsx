import {
  CATALOGUE_ACTION,
  CV_ACTION,
  counterOf,
  currentInjury,
  type Injury,
  MATCH_ACTION,
  RENEW_ACTION,
  RETIRE_ACTION,
  REVIEW_ACTION,
  TURN_OUT_ACTION,
  treatmentCost,
  YEAR_AHEAD_ACTION,
  YEAR_AHEAD_SUBJECT,
} from "@stable/sim";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PlayerHeader } from "../../components/PlayerHeader";
import { formatMoney, formatPersonShort, formatShortDate } from "../../lib/format";
import { personRoleWords, signOff } from "../../lib/people";
import { showToast } from "../../state/toast-store";
import { useWorldStore } from "../../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  Pane,
  Screen,
  shadow,
  space,
  type,
} from "../../ui";

/** One inbox message. Opening it marks it read. */
export default function MessageScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const markRead = useWorldStore((s) => s.markRead);
  const decideInjury = useWorldStore((s) => s.decideInjury);
  const acceptAim = useWorldStore((s) => s.acceptAim);
  const turnOutForWinter = useWorldStore((s) => s.turnOutForWinter);
  const answerRetirement = useWorldStore((s) => s.answerRetirement);
  const acceptCounter = useWorldStore((s) => s.acceptCounter);
  const answerPoach = useWorldStore((s) => s.answerPoach);
  const answerRenewal = useWorldStore((s) => s.answerRenewal);
  const message = useMemo(() => world?.messages.find((m) => m.id === id) ?? null, [world, id]);
  // The race a message names: its result once run, its card before (4 Dec 2026, when every race button opened a result).
  const race = useMemo(
    () => (message?.race_id ? world?.races.find((r) => r.id === message.race_id) : undefined),
    [world, message],
  );
  const from = useMemo(
    () => (message?.from_person ? world?.people.find((p) => p.id === message.from_person) : null),
    [world, message],
  );
  const horse = useMemo(
    () => (message?.horse_id ? world?.horses.find((h) => h.id === message.horse_id) : null),
    [world, message],
  );

  useEffect(() => {
    if (id && message && message.read_at === null) markRead(id);
  }, [id, message, markRead]);

  if (!world || !message) {
    return (
      <Screen header={<PlayerHeader />} topInset={false}>
        <Pane padding={14}>
          <BodyText>Message not found.</BodyText>
        </Pane>
      </Screen>
    );
  }

  const role = from ? personRoleWords(from) : "";

  return (
    <Screen
      header={<PlayerHeader />}
      topInset={false}
      footer={
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          {message.kind === "injury" && message.actions.length > 0 ? (
            // Two rows (7 Dec 2026: five buttons in one row were unreadable): rest or treat,
            // then retiring, which asks first.
            <View style={styles.injuryButtons}>
              <View style={styles.injuryRow}>
                <Button
                  label="Rest"
                  variant="secondary"
                  flex
                  onPress={() => decideInjury(message.id, "rest")}
                />
                <Button
                  label={
                    horse && currentInjury(horse)
                      ? `Treat · ${formatMoney(treatmentCost(currentInjury(horse) as Injury))}`
                      : "Treat"
                  }
                  flex
                  onPress={() => decideInjury(message.id, "treat")}
                />
              </View>
              <Button
                label="Retire"
                variant="secondary"
                height={40}
                onPress={() =>
                  Alert.alert(
                    `Retire ${horse?.name ?? "the horse"}?`,
                    "It leaves the yard for good. Its record is kept under Office, History.",
                    [
                      { text: "Not yet", style: "cancel" },
                      {
                        text: "Retire",
                        style: "destructive",
                        onPress: () => decideInjury(message.id, "retire"),
                      },
                    ],
                  )
                }
              />
            </View>
          ) : null}
          {horse &&
          !(message.kind === "injury" && message.actions.length > 0) &&
          !message.actions.includes(RETIRE_ACTION) ? (
            <Button
              label={horse.name}
              variant="secondary"
              flex
              onPress={() => router.push({ pathname: "/horse/[id]", params: { id: horse.id } })}
            />
          ) : null}
          {message && counterOf(message) !== null ? (
            <Button
              label={`Accept · ${formatMoney(counterOf(message) ?? 0)}`}
              flex
              onPress={() => {
                const r = acceptCounter(message.id);
                if (!r.ok) showToast("Couldn't buy", r.reason);
              }}
            />
          ) : null}
          {message.kind !== "injury" && message.actions.includes(RETIRE_ACTION) ? (
            <>
              <Button
                label="Keep going"
                variant="secondary"
                flex
                onPress={() => {
                  answerRetirement(message.id, "keep");
                  showToast("Kept going", horse?.name);
                }}
              />
              <Button
                label="Retire"
                flex
                onPress={() =>
                  Alert.alert(
                    `Retire ${horse?.name ?? "the horse"}?`,
                    "It leaves the yard for good. Its record is kept under Office, History.",
                    [
                      { text: "Not yet", style: "cancel" },
                      {
                        text: "Retire",
                        style: "destructive",
                        onPress: () => {
                          answerRetirement(message.id, "retire");
                          showToast("Retired", horse?.name);
                        },
                      },
                    ],
                  )
                }
              />
            </>
          ) : null}
          {message.actions.includes(CV_ACTION) && message.from_person ? (
            <Button
              label="View CV"
              flex
              onPress={() =>
                router.push({ pathname: "/staff/[id]", params: { id: message.from_person ?? "" } })
              }
            />
          ) : null}
          {message.actions.includes(MATCH_ACTION) ? (
            <>
              <Button
                label="Let go"
                variant="secondary"
                flex
                onPress={() => {
                  answerPoach("let_go");
                  showToast("Let go");
                }}
              />
              <Button
                label="Match"
                flex
                onPress={() => {
                  answerPoach("match");
                  showToast("Matched");
                }}
              />
            </>
          ) : null}
          {message.actions.includes(RENEW_ACTION) ? (
            <>
              <Button
                label="Let go"
                variant="secondary"
                flex
                onPress={() => {
                  answerRenewal("let_go");
                  showToast("Not renewing");
                }}
              />
              <Button
                label="Renew"
                flex
                onPress={() => {
                  answerRenewal("renew");
                  showToast("Renewed");
                }}
              />
            </>
          ) : null}
          {message.actions.includes(REVIEW_ACTION) ? (
            <Button
              label="Open the review"
              flex
              onPress={() => router.push(`/review/${message.date.slice(0, 4)}`)}
            />
          ) : null}
          {message.actions.includes(YEAR_AHEAD_ACTION) || message.subject === YEAR_AHEAD_SUBJECT ? (
            <Button
              label="Open the year ahead"
              flex
              onPress={() => router.push({ pathname: "/year-ahead", params: { id: message.id } })}
            />
          ) : null}
          {message.actions.includes(TURN_OUT_ACTION) ? (
            <Button
              label="Turn them out"
              flex
              onPress={() => {
                turnOutForWinter(message.id);
                showToast("Turned out for the winter");
              }}
            />
          ) : null}
          {message.actions.includes(CATALOGUE_ACTION) ? (
            <Button label="Open the catalogue" flex onPress={() => router.push("/sale")} />
          ) : null}
          {message.race_id && message.actions.includes("aim") ? (
            <Button
              label="Aim at it"
              flex
              onPress={() => {
                acceptAim(message.id);
                showToast("Aimed", race ? race.name : undefined);
              }}
            />
          ) : null}
          {message.race_id && !(message.kind === "injury" && message.actions.length > 0) ? (
            <Button
              label={race?.status === "run" ? "Result" : "Race card"}
              variant={message.actions.includes("aim") ? "secondary" : "primary"}
              flex
              onPress={() =>
                race?.status === "run"
                  ? router.push({
                      pathname: "/race/live/[id]",
                      params: { id: message.race_id ?? "", mode: "result" },
                    })
                  : router.push({ pathname: "/race/[id]", params: { id: message.race_id ?? "" } })
              }
            />
          ) : null}
        </View>
      }
    >
      <View style={styles.titleRow}>
        <View style={styles.titleText}>
          <DisplayText
            size={15}
            weight={700}
            uppercase
            tracking={0.06}
            color={colors.textSoft}
            style={shadow.text}
          >
            {formatShortDate(message.date)}
            {from
              ? ` · ${formatPersonShort(from.first_name, from.last_name)}`
              : message.kind === "vet_warning"
                ? " · The vet"
                : message.kind === "stewards"
                  ? " · The stewards"
                  : message.kind === "market"
                    ? " · The market"
                    : message.kind === "reminder" || message.kind === "following"
                      ? " · The office"
                      : message.kind === "yard_note"
                        ? " · The yard"
                        : message.kind === "welcome"
                          ? " · The yard"
                          : message.kind === "statement" ||
                              message.kind === "game_over" ||
                              message.kind === "owner_late"
                            ? " · The bank"
                            : ""}
            {role ? `, ${role}` : ""}
          </DisplayText>
          <DisplayText size={type.screenTitleLong} weight={800} uppercase style={shadow.text}>
            {message.subject}
          </DisplayText>
        </View>
      </View>

      <Pane padding={16} leftBorder={colors.accent}>
        {message.body.split("\n\n").map((para, i) => (
          <BodyText
            key={`${message.id}:${para}`}
            style={i > 0 ? styles.para : undefined}
            italic={i > 0}
          >
            {para}
          </BodyText>
        ))}
        {from ? <Caption style={styles.sign}>— {signOff(from)}</Caption> : null}
      </Pane>
      <View style={{ height: space[2] }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  injuryButtons: { flex: 1, gap: 8 },
  injuryRow: { flexDirection: "row", gap: 8 },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  titleText: { flex: 1, minWidth: 0 },
  para: { marginTop: 12 },
  sign: { marginTop: 10 },
  footer: { flexDirection: "row", gap: 8, paddingHorizontal: space[4], paddingTop: space[2] },
});
