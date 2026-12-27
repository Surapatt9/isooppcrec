// เลือกว่าจะบันทึกค่าใดเอง แล้วเปิดแบบฟอร์มนั้น
import { useState } from 'react';

import { useT } from '@/i18n';
import { List, NavRow } from '../Card';
import type { IconName } from '../Icon';
import { Sheet } from '../Sheet';
import { EntrySheet, type Entry, type FormName } from './EntrySheet';

export const CHOICES: readonly [FormName, IconName][] = [
  ['glucose', 'droplet'], ['body', 'scale'], ['pressure', 'stethoscope'], ['workout', 'dumbbell'], ['sleep', 'moon'],
];

export function QuickEntry({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const [entry, setEntry] = useState<Entry | null>(null);
  return (
    <>
      <Sheet open={open} title={t('entry.title')} onClose={onClose}>
        <List>
          {CHOICES.map(([form, icon]) => (
            <NavRow
              key={form}
              icon={icon}
              name={t(`entry.name.${form}`)}
              sub={t(`entry.from.${form}`)}
              onPress={() => {
                onClose();
                setEntry({ form });
              }}
            />
          ))}
        </List>
      </Sheet>
      <EntrySheet entry={entry} onClose={() => setEntry(null)} />
    </>
  );
}
