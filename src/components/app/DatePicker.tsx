import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Chip, DirectionalIcon, PressableScale, Sheet, Text, TextField } from '@/components/ui';
import { useLanguage } from '@/i18n';
import { formatDate, formatTime, todayBeirut } from '@/lib/dates';
import { colors } from '@/theme/tokens';

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

type MonthGridProps = {
  month: { y: number; m: number };
  onMonthChange: (m: { y: number; m: number }) => void;
  selected?: string | null;
  onSelect?: (date: string) => void;
  minDate?: string;
  /** Per-day decoration: dot color or a filled background. */
  marks?: Record<string, { dot?: string; fill?: string; strike?: boolean }>;
  disabled?: (date: string) => boolean;
};

/** Month calendar grid, Monday first. Used by the date picker and the creative calendar. */
export function MonthGrid({ month, onMonthChange, selected, onSelect, minDate, marks, disabled }: MonthGridProps) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const today = todayBeirut();
  const first = new Date(Date.UTC(month.y, month.m, 1));
  const daysInMonth = new Date(Date.UTC(month.y, month.m + 1, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7;
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);

  const title = new Intl.DateTimeFormat(`${language === 'ar' ? 'ar-LB' : 'en-GB'}-u-nu-latn`, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(first);
  const weekdays = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(`${language === 'ar' ? 'ar-LB' : 'en-GB'}`, { weekday: 'narrow', timeZone: 'UTC' });
    return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(Date.UTC(2024, 0, 1 + i))));
  }, [language]);

  const shift = (d: number) => {
    const n = new Date(Date.UTC(month.y, month.m + d, 1));
    onMonthChange({ y: n.getUTCFullYear(), m: n.getUTCMonth() });
  };
  const canGoBack = !minDate || iso(month.y, month.m, 1) > minDate.slice(0, 8) + '01';

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <PressableScale accessibilityRole="button" accessibilityLabel={t('calendar.prevMonth')} onPress={() => shift(-1)} disabled={!canGoBack} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: canGoBack ? 1 : 0.3 }}>
          <DirectionalIcon icon={ChevronLeft} />
        </PressableScale>
        <Text variant="heading">{title}</Text>
        <PressableScale accessibilityRole="button" accessibilityLabel={t('calendar.nextMonth')} onPress={() => shift(1)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <DirectionalIcon icon={ChevronRight} />
        </PressableScale>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {weekdays.map((w, i) => (
          <Text key={i} variant="captionStrong" color="ink3" align="center" style={{ flex: 1 }}>
            {w}
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((d, i) => {
          if (d === null) return <View key={i} style={{ width: `${100 / 7}%`, height: 46 }} />;
          const date = iso(month.y, month.m, d);
          const isSel = date === selected;
          const mark = marks?.[date];
          const off = (minDate && date < minDate) || disabled?.(date);
          return (
            <Pressable
              key={i}
              disabled={!onSelect || !!off}
              onPress={() => onSelect?.(date)}
              accessibilityRole="button"
              accessibilityState={{ selected: isSel, disabled: !!off }}
              accessibilityLabel={formatDate(date, { year: true })}
              style={{ width: `${100 / 7}%`, height: 46, alignItems: 'center', justifyContent: 'center' }}
            >
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: isSel ? colors.ink : mark?.fill ?? 'transparent',
                  borderWidth: date === today && !isSel ? 1.5 : 0,
                  borderColor: colors.amber,
                }}
              >
                <Text
                  variant="label"
                  ltr
                  style={{
                    color: isSel ? colors.surface : off ? colors.lineStrong : colors.ink,
                    textDecorationLine: mark?.strike ? 'line-through' : 'none',
                  }}
                >
                  {String(d)}
                </Text>
              </View>
              {mark?.dot ? <View style={{ position: 'absolute', bottom: 2, width: 5, height: 5, borderRadius: 3, backgroundColor: mark.dot }} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function initialMonth(value?: string | null) {
  const base = value ?? todayBeirut();
  return { y: Number(base.slice(0, 4)), m: Number(base.slice(5, 7)) - 1 };
}

type DateFieldProps = {
  label: string;
  value: string | null;
  onChange: (date: string) => void;
  minDate?: string;
  error?: string;
  disabled?: (date: string) => boolean;
};

/** Field that opens a calendar sheet. */
export function DateField({ label, value, onChange, minDate, error, disabled }: DateFieldProps) {
  const { t } = useTranslation();
  const ref = useRef<BottomSheetModal>(null);
  const [month, setMonth] = useState(() => initialMonth(value ?? minDate));
  const [draft, setDraft] = useState<string | null>(value);
  return (
    <>
      <FieldButton label={label} value={value ? formatDate(value, { year: true }) : t('common.choose')} empty={!value} error={error} onPress={() => { setDraft(value); ref.current?.present(); }} />
      <Sheet ref={ref} title={label}>
        <MonthGrid month={month} onMonthChange={setMonth} selected={draft} onSelect={setDraft} minDate={minDate} disabled={disabled} />
        <Button
          label={t('common.done')}
          fullWidth
          disabled={!draft}
          onPress={() => {
            if (draft) onChange(draft);
            ref.current?.dismiss();
          }}
        />
      </Sheet>
    </>
  );
}

const TIMES = Array.from({ length: 34 }, (_, i) => {
  const mins = 6 * 60 + i * 30; // 06:00 → 22:30
  return `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;
});

/** Start-time field: half-hour chips in a sheet (12-hour labels). */
export function TimeField({ label, value, onChange, error }: { label: string; value: string | null; onChange: (t: string) => void; error?: string }) {
  const { t } = useTranslation();
  const ref = useRef<BottomSheetModal>(null);
  return (
    <>
      <FieldButton label={label} value={value ? formatTime(value) : t('common.choose')} empty={!value} error={error} onPress={() => ref.current?.present()} />
      <Sheet ref={ref} title={label}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {TIMES.map((tm) => (
            <Chip
              key={tm}
              compact
              label={formatTime(tm)}
              selected={value?.slice(0, 5) === tm}
              onPress={() => {
                onChange(tm);
                ref.current?.dismiss();
              }}
            />
          ))}
        </View>
      </Sheet>
    </>
  );
}

/** A tappable, non-editable TextField look. */
export function FieldButton({ label, value, onPress, empty, error, icon }: { label: string; value: string; onPress: () => void; empty?: boolean; error?: string; icon?: ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`}>
      <View pointerEvents="none">
        <TextField label={label} value={empty ? '' : value} placeholder={empty ? value : undefined} editable={false} error={error} />
      </View>
      {icon}
    </Pressable>
  );
}
