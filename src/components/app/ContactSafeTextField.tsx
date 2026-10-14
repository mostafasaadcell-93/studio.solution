import { forwardRef, useMemo } from 'react';
import type { TextInput, TextInputProps } from 'react-native';
import { useTranslation } from 'react-i18next';

import { TextField } from '@/components/ui';
import { containsContactInfo, type ContactRule } from '@/lib/contactFilter';

type Props = Omit<TextInputProps, 'style'> & {
  label: string;
  value: string;
  maxLengthCounter?: boolean;
  helper?: string;
  error?: string;
};

/** Mirrors the database contact filter for instant feedback (the DB is the real gate). */
export function useContactFilter(value: string | string[] | undefined) {
  const { t } = useTranslation();
  return useMemo(() => {
    const list = Array.isArray(value) ? value : [value ?? ''];
    let rule: ContactRule | null = null;
    for (const v of list) rule = rule ?? containsContactInfo(v);
    return { blocked: rule !== null, rule, message: rule ? t('contact.blocked') : undefined };
  }, [value, t]);
}

/** A TextField that warns as the user types contact details. Disable Save while `blocked`. */
export const ContactSafeTextField = forwardRef<TextInput, Props>(function ContactSafeTextField({ value, error, helper, ...rest }, ref) {
  const { message } = useContactFilter(value);
  return <TextField ref={ref} value={value} error={message ?? error} helper={helper} {...rest} />;
});
