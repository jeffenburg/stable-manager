import { StyleSheet, TextInput, type TextInputProps, View } from "react-native";
import { Label } from "./Text";
import { colors, fontFamily, lines, tapTarget } from "./tokens";

interface TextFieldProps extends TextInputProps {
  /** The 10px uppercase label above the field. */
  label?: string;
}

/** A glass text field: hairline border, body face, the accent as the caret. */
export function TextField({ label, style, ...rest }: TextFieldProps) {
  return (
    <View style={styles.wrap}>
      {label ? <Label>{label}</Label> : null}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.faint}
        selectionColor={colors.accent}
        {...rest}
        style={[styles.input, style]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 4 },
  input: {
    minHeight: tapTarget,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: lines.pane,
    backgroundColor: "rgba(0,0,0,0.35)",
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: fontFamily.body,
    fontSize: 15,
  },
});
