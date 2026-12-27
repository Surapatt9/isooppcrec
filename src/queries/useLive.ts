// อ่านข้อมูลในเครื่องและอ่านใหม่เองเมื่อข้อมูลเปลี่ยน ระหว่างอ่านใหม่ยังแสดงของเดิม หน้าจอจึงไม่กะพริบ
import { useEffect, useEffectEvent, useState } from 'react';
import { AppState } from 'react-native';

import { onChange } from '@/db/changes';
import { addDays, dayBounds, localDay, phoneTimezone, type LocalDay } from '@/engine/time';

export interface Live<T> {
  data: T | undefined;
  /** อ่านไม่สำเร็จ ไม่ใช่ไม่มีข้อมูล */
  failed: boolean;
  /** ยังไม่เคยอ่านสำเร็จ */
  loading: boolean;
  reload: () => void;
}

/**
 * tables = ตารางที่ต้องฟัง (null คือทุกตาราง)
 * key = สิ่งที่เปลี่ยนแล้วต้องอ่านใหม่ เช่น ช่วงวันที่
 */
export function useLive<T>(tables: readonly string[] | null, key: string, read: () => Promise<T>): Live<T> {
  const [state, setState] = useState<{ data: T | undefined; failed: boolean }>({ data: undefined, failed: false });
  const [round, setRound] = useState(0);
  const latest = useEffectEvent(read);
  const watched = tables?.join('|') ?? null;

  useEffect(() => {
    let current = 0;
    let stopped = false;
    const run = () => {
      const mine = ++current;
      const fresh = () => !stopped && mine === current;
      latest().then(
        (data) => fresh() && setState({ data, failed: false }),
        () => fresh() && setState((before) => ({ ...before, failed: true })),
      );
    };
    run();
    const stop = onChange(watched === null ? null : watched.split('|'), run);
    return () => {
      stopped = true;
      stop();
    };
  }, [watched, key, round]);

  return { ...state, loading: state.data === undefined && !state.failed, reload: () => setRound((r) => r + 1) };
}

/** วันนี้ตามเวลาของมือถือ เปลี่ยนเองเมื่อข้ามเที่ยงคืนหรือกลับเข้าแอปในวันใหม่ */
export function useTodayDate(): LocalDay {
  const [today, setToday] = useState(() => localDay(Date.now(), phoneTimezone()));
  useEffect(() => {
    const check = () => setToday(localDay(Date.now(), phoneTimezone()));
    const untilMidnight = Date.parse(dayBounds(addDays(today, 1), phoneTimezone()).start) - Date.now();
    const timer = setTimeout(check, Math.max(1000, untilMidnight + 500));
    const back = AppState.addEventListener('change', (state) => state === 'active' && check());
    return () => {
      clearTimeout(timer);
      back.remove();
    };
  }, [today]);
  return today;
}

/** เวลาตอนนี้ เดินทุกนาทีและทันทีที่กลับเข้าแอป */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 60_000);
    const back = AppState.addEventListener('change', (state) => state === 'active' && tick());
    return () => {
      clearInterval(timer);
      back.remove();
    };
  }, []);
  return now;
}
