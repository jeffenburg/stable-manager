import { PlayerHeader } from "../../components/PlayerHeader";
import { BodyText, colors, DisplayText, Pane, Screen, shadow, type } from "../../ui";

/** Racing: the race finder arrives in step 7. */
export default function RacingScreen() {
  return (
    <Screen header={<PlayerHeader />} topInset={false}>
      <DisplayText
        size={type.screenTitle}
        weight={800}
        uppercase
        tracking={0.01}
        style={shadow.text}
      >
        Racing
      </DisplayText>
      <Pane padding={14}>
        <BodyText color={colors.textSoft}>The race finder is built in step 7.</BodyText>
      </Pane>
    </Screen>
  );
}
