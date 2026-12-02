import { useRouter } from "expo-router";
import { PlayerHeader } from "../../components/PlayerHeader";
import { useWorldStore } from "../../state/world-store";
import { DisplayText, ListRow, Pane, Screen, shadow, type } from "../../ui";

/** Office: finances, staff, owners and facilities come later; the dev screen lives here. */
export default function OfficeScreen() {
  const router = useRouter();
  const closeCareer = useWorldStore((s) => s.closeCareer);
  return (
    <Screen header={<PlayerHeader />} topInset={false}>
      <DisplayText
        size={type.screenTitle}
        weight={800}
        uppercase
        tracking={0.01}
        style={shadow.text}
      >
        Office
      </DisplayText>
      <Pane>
        <ListRow title="Finances" subtitle="Monthly P&L, fees and prize money" />
        <ListRow title="Staff" subtitle="Hiring and contracts" />
        <ListRow title="Owners" subtitle="Who sends you horses" />
        <ListRow
          title="Careers"
          subtitle="Save and switch career, or start another"
          chevron
          onPress={() => void closeCareer()}
        />
        <ListRow
          title="Developer"
          subtitle="Seed, saves, API health, UI gallery"
          chevron
          onPress={() => router.push("/dev")}
          last
        />
      </Pane>
    </Screen>
  );
}
