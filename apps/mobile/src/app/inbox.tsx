import { inbox } from "@stable/sim";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { MessageRow } from "../components/MessageRow";
import { PlayerHeader } from "../components/PlayerHeader";
import { showToast } from "../state/toast-store";
import { useWorldStore } from "../state/world-store";
import { BodyText, Button, Caption, colors, DisplayText, Pane, Screen, shadow, type } from "../ui";

/** The whole inbox, newest first, from the header's envelope. Home shows the top of it. */
export default function InboxScreen() {
  const router = useRouter();
  const world = useWorldStore((s) => s.world);
  const markAllRead = useWorldStore((s) => s.markAllRead);
  const messages = useMemo(() => (world ? inbox(world) : []), [world]);
  const people = useMemo(() => new Map((world?.people ?? []).map((p) => [p.id, p])), [world]);
  const [page, setPage] = useState(0);
  if (!world) return null;
  const unread = messages.filter((m) => m.read_at === null).length;
  // Pages of PAGE_SIZE, newest first (6 Dec 2026); a page past the end (messages gone) clamps.
  const pages = Math.max(1, Math.ceil(messages.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const shown = messages.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  const pager =
    pages > 1 ? (
      <Pager page={current} pages={pages} total={messages.length} onChange={setPage} />
    ) : null;

  return (
    // Keyed by page, so turning one starts at the top of the list.
    <Screen key={current} header={<PlayerHeader />} topInset={false}>
      <View style={styles.titleRow}>
        <View style={styles.titleText}>
          <DisplayText
            size={type.screenTitle}
            weight={800}
            uppercase
            tracking={0.01}
            style={shadow.text}
          >
            Inbox
          </DisplayText>
          <Caption style={shadow.text}>
            {messages.length === 0
              ? "Nothing yet"
              : `${messages.length} ${messages.length === 1 ? "message" : "messages"}${unread > 0 ? ` · ${unread} unread` : ""}`}
          </Caption>
        </View>
        {unread > 0 ? (
          <Button
            label="Mark all read"
            variant="secondary"
            height={36}
            onPress={() => {
              markAllRead();
              showToast("Inbox", `${unread} marked read`);
            }}
          />
        ) : null}
      </View>
      {pager}
      <Pane>
        {messages.length === 0 ? (
          <View style={styles.empty}>
            <BodyText color={colors.muted}>
              The yard writes after each of our runs; owners and staff follow.
            </BodyText>
          </View>
        ) : null}
        {shown.map((m, i) => (
          <MessageRow
            key={m.id}
            message={m}
            from={m.from_person ? (people.get(m.from_person) ?? null) : null}
            last={i === shown.length - 1}
            onPress={() => router.push({ pathname: "/message/[id]", params: { id: m.id } })}
          />
        ))}
      </Pane>
      {pager}
    </Screen>
  );
}

const PAGE_SIZE = 25;

/** Newer and Older either side of where the page sits: "26–50 of 212". */
function Pager({
  page,
  pages,
  total,
  onChange,
}: {
  page: number;
  pages: number;
  total: number;
  onChange: (page: number) => void;
}) {
  const from = page * PAGE_SIZE + 1;
  const to = Math.min(total, (page + 1) * PAGE_SIZE);
  return (
    <View style={styles.pager}>
      <Button
        label="‹ Newer"
        variant="secondary"
        height={36}
        disabled={page === 0}
        onPress={() => onChange(page - 1)}
      />
      <Caption align="center" style={[styles.pagerText, shadow.text]}>
        {from}–{to} of {total}
      </Caption>
      <Button
        label="Older ›"
        variant="secondary"
        height={36}
        disabled={page >= pages - 1}
        onPress={() => onChange(page + 1)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  titleText: { flex: 1, minWidth: 0 },
  empty: { padding: 14 },
  pager: { flexDirection: "row", alignItems: "center", gap: 10 },
  pagerText: { flex: 1 },
});
