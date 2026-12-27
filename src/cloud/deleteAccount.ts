// ลบบัญชีบนคลาวด์แล้วล้างข้อมูลในเครื่องนี้ ถ้าเซิร์ฟเวอร์ลบไม่สำเร็จ ข้อมูลในเครื่องยังอยู่ให้ลองใหม่ได้
import { FunctionsHttpError } from '@supabase/supabase-js';

import { eraseEverything } from '../privacy/deleteData';
import { cloud, cloudReady, forgetClient } from './client';
import { CloudError, problemOf, type CloudProblem } from './problems';
import { currentAccount, signedInUser, stopWatching } from './session';

const REPLIES: Record<string, CloudProblem> = { not_signed_in: 'signed_out', second_step_required: 'second_step' };

async function deleteOnServer(): Promise<void> {
  await signedInUser();
  const { error } = await cloud().functions.invoke('account-delete', { method: 'POST' });
  if (!error) return;
  if (error instanceof FunctionsHttpError) {
    const reply = (await error.context.json().catch(() => ({}))) as { code?: string };
    throw new CloudError(REPLIES[reply.code ?? ''] ?? 'server');
  }
  throw new CloudError(error.name === 'FunctionsFetchError' ? 'offline' : problemOf(error));
}

export async function deleteAccountAndData(): Promise<void> {
  if (cloudReady && (await currentAccount())) await deleteOnServer();
  await eraseHere();
}

/** ล้างเฉพาะเครื่องนี้ บัญชีและสำเนาบนคลาวด์ยังอยู่ */
export async function eraseHere(): Promise<void> {
  stopWatching();
  await forgetClient();
  await eraseEverything();
}
