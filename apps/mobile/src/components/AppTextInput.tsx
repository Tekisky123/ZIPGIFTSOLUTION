import { forwardRef, type ComponentRef } from 'react';
import { TextInput as RNTextInput, type TextInputProps } from 'react-native';
import { COLORS } from '../theme/colors';

/**
 * Shared TextInput with explicit dark text and visible placeholder colors so Android
 * Dark Mode / OEM theme overrides never turn typed text or placeholders invisible on light cards.
 */
export const AppTextInput = forwardRef<ComponentRef<typeof RNTextInput>, TextInputProps>(
  function AppTextInput(
    { placeholderTextColor, selectionColor, cursorColor, style, ...rest },
    ref,
  ) {
  return (
    <RNTextInput
      ref={ref}
      placeholderTextColor={placeholderTextColor ?? COLORS.slate500}
      selectionColor={selectionColor ?? COLORS.gold600}
      cursorColor={cursorColor ?? COLORS.navy900}
      style={[{ color: COLORS.navy900 }, style]}
      {...rest}
    />
  );
});
