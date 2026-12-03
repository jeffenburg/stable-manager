import { careerSummary } from "@stable/sim";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatMoney, formatShortDate } from "../lib/format";
import { useWorldStore } from "../state/world-store";
import {
  BodyText,
  Button,
  Caption,
  colors,
  DisplayText,
  HeadlineStrip,
  Label,
  Pane,
  Screen,
  shadow,
  type,
} from "../ui";

/**
 * Game over (DESIGN.md §10 "The bank"): three month-ends past the overdraft
 * limit. The career's numbers, then keep the save to read or go back to the
 * careers list. Read-only means Continue and entries are off; the yard, the
 * form book and the inbox stay open.
 */
export function GameOverScreen({ onKeep }: { onKeep: () => void }) {
  const insets = useSafeAreaInsets();
  const world = useWorldStore((s) => s.world);
  const closeCareer = useWorldStore((s) => s.closeCareer);
  if (!world?.player) return null;
  const s = careerSummary(world);
  const stable = world.stables.find((st) => st.id === world.player_stable_id);
  return (
    <Screen scroll={false}>
      <View style={styles.centre}>
        <View style={styles.title}>
          <DisplayText size={13} weight={700} uppercase tracking={0.12} color={colors.bad}>
            {world.player.game_over_on ? formatShortDate(world.player.game_over_on) : ""}
          </DisplayText>
          <DisplayText
            size={type.screenTitle}
            weight={800}
            uppercase
            tracking={0.01}
            style={shadow.text}
          >
            The bank has called it
          </DisplayText>
          <BodyText color={colors.textSoft} style={shadow.text}>
            {`Three month-ends past the overdraft limit of ${formatMoney(stable?.overdraft_limit ?? 0)}. The account is closed and the licence lapses.`}
          </BodyText>
        </View>
        <Pane padding={14} contentStyle={styles.summary}>
          <Label>{world.player.stable_name} · the career</Label>
          <HeadlineStrip
            items={[
              { value: String(s.weeks), label: "Weeks" },
              { value: String(s.runs), label: "Runs" },
              { value: String(s.wins), label: "Wins", color: s.wins > 0 ? colors.good : undefined },
              { value: String(s.places), label: "Places" },
            ]}
          />
          <HeadlineStrip
            items={[
              { value: formatMoney(s.prize_money), label: "Prize money" },
              { value: formatMoney(s.fees_in), label: "Fees in" },
              { value: formatMoney(s.final_balance), label: "Closing", color: colors.bad },
            ]}
          />
          <Caption>
            The save stays on the phone to read: the yard, the form book and the inbox stay open;
            Continue and entries are off.
          </Caption>
        </Pane>
        <View style={[styles.buttons, { paddingBottom: Math.max(insets.bottom, 8) }]}>
          <Button label="Keep the save to read" variant="secondary" height={48} onPress={onKeep} />
          <Button label="Back to careers" height={48} onPress={() => void closeCareer()} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centre: { flex: 1, justifyContent: "center", gap: 16 },
  title: { gap: 6 },
  summary: { gap: 10 },
  buttons: { gap: 10 },
});
