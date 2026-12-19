import { Alert, Platform, type AlertButton, type AlertOptions } from 'react-native';

export function showAlert(title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions) {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, buttons, options);
    return;
  }

  const text = message ? `${title}\n\n${message}` : title;
  if (!buttons || buttons.length === 0) {
    window.alert(text);
    return;
  }
  if (buttons.length === 1) {
    window.alert(text);
    buttons[0]?.onPress?.();
    return;
  }

  const cancel = buttons.find((button) => button.style === 'cancel');
  const actions = buttons.filter((button) => button.style !== 'cancel');
  if (actions.length === 1) {
    if (window.confirm(text)) actions[0]?.onPress?.();
    else {
      cancel?.onPress?.();
      options?.onDismiss?.();
    }
    return;
  }

  const labels = actions.map((button, index) => `${index + 1}. ${button.text}`).join('\n');
  const choice = window.prompt(`${text}\n\n${labels}\n\nEnter a number, or leave blank to cancel.`, '1');
  if (choice == null || choice.trim() === '') {
    cancel?.onPress?.();
    options?.onDismiss?.();
    return;
  }
  const selected = actions[Number(choice) - 1];
  if (selected) selected.onPress?.();
  else {
    cancel?.onPress?.();
    options?.onDismiss?.();
  }
}
