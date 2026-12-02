import { PlayerHeader } from "../../components/PlayerHeader";
import { BodyText, colors, DisplayText, Pane, Screen, shadow, type } from "../../ui";

/** Market: sales, claimers and private offers come with Phase 2. */
export default function MarketScreen() {
  return (
    <Screen header={<PlayerHeader />} topInset={false}>
      <DisplayText
        size={type.screenTitle}
        weight={800}
        uppercase
        tracking={0.01}
        style={shadow.text}
      >
        Market
      </DisplayText>
      <Pane padding={14}>
        <BodyText color={colors.textSoft}>No sales catalogues yet.</BodyText>
      </Pane>
    </Screen>
  );
}
