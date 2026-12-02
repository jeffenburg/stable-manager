import { useRouter } from "expo-router";
import { PlayerHeader } from "../../components/PlayerHeader";
import { DisplayText, ListRow, Pane, Screen, shadow, type } from "../../ui";

/** Office: finances, staff, owners and facilities come later; the dev screen lives here. */
export default function OfficeScreen() {
  const router = useRouter();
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
          title="Developer"
          subtitle="Seed, regenerate, API health, UI gallery"
          chevron
          onPress={() => router.push("/dev")}
          last
        />
      </Pane>
    </Screen>
  );
}
