import { View } from "react-native";
import { PlayerHeader } from "../../components/PlayerHeader";
import { usePlayerHorses, usePlayerStable } from "../../state/selectors";
import { BodyText, colors, DisplayText, NumberText, Pane, Screen, shadow, type } from "../../ui";

/** Yard: the horse list arrives in step 5. */
export default function YardScreen() {
  const stable = usePlayerStable();
  const horses = usePlayerHorses();
  return (
    <Screen header={<PlayerHeader />} topInset={false}>
      <View
        style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}
      >
        <DisplayText
          size={type.screenTitle}
          weight={800}
          uppercase
          tracking={0.01}
          style={shadow.text}
        >
          Yard
        </DisplayText>
        <View style={{ flexDirection: "row", alignItems: "baseline" }}>
          <NumberText value={horses.length} size={type.headline} style={shadow.text} />
          <DisplayText size={type.sectionTab} color={colors.label} style={shadow.text}>
            {` / ${stable?.box_count ?? 0} boxes`}
          </DisplayText>
        </View>
      </View>
      <Pane padding={14}>
        <BodyText color={colors.textSoft}>The horse list is built in step 5.</BodyText>
      </Pane>
    </Screen>
  );
}
