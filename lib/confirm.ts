import { Alert, Platform } from "react-native";

/** Cross-platform destructive-action confirmation dialog (Alert on native, window.confirm on web). */
export function confirmAction(
  title: string,
  message: string,
  confirmLabel: string,
  onConfirm: () => void | Promise<void>,
): void {
  if (Platform.OS === "web") {
    if (typeof window !== "undefined" && window.confirm(`${title}\n\n${message}`)) {
      void onConfirm();
    }
    return;
  }
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    {
      text: confirmLabel,
      style: "destructive",
      onPress: () => {
        void onConfirm();
      },
    },
  ]);
}

/** Cross-platform notice alert (Alert on native, window.alert on web). */
export function showNotice(title: string, message?: string): void {
  if (Platform.OS === "web") {
    if (typeof window !== "undefined") {
      window.alert(message ? `${title}: ${message}` : title);
    }
    return;
  }
  Alert.alert(title, message);
}
