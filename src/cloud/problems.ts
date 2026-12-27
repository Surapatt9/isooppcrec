// แปลงข้อผิดพลาดของบริการบัญชีและคลาวด์เป็นรหัสที่หน้าจอมีข้อความรองรับ ไม่แสดงข้อความดิบจากเซิร์ฟเวอร์
import { isAuthError } from '@supabase/supabase-js';

import { ConsentRequiredError } from '../privacy/consents';
import { CloudOffError } from './client';

export type CloudProblem =
  | 'not_configured' | 'offline' | 'signed_out' | 'second_step' | 'consent' | 'wrong_password' | 'not_confirmed' | 'too_many'
  | 'weak_password' | 'same_password' | 'wrong_code' | 'expired_link' | 'provider_off' | 'server';

export class CloudError extends Error {
  override name = 'CloudError';
  constructor(readonly problem: CloudProblem) {
    super(problem);
  }
}

const FROM_AUTH: Record<string, CloudProblem> = {
  invalid_credentials: 'wrong_password',
  email_not_confirmed: 'not_confirmed',
  over_request_rate_limit: 'too_many',
  over_email_send_rate_limit: 'too_many',
  weak_password: 'weak_password',
  same_password: 'same_password',
  mfa_verification_failed: 'wrong_code',
  mfa_verification_rejected: 'wrong_code',
  mfa_challenge_expired: 'wrong_code',
  insufficient_aal: 'second_step',
  otp_expired: 'expired_link',
  flow_state_expired: 'expired_link',
  flow_state_not_found: 'expired_link',
  bad_code_verifier: 'expired_link',
  pkce_code_verifier_not_found: 'expired_link',
  bad_oauth_state: 'expired_link',
  provider_disabled: 'provider_off',
  oauth_provider_not_supported: 'provider_off',
  session_not_found: 'signed_out',
  session_expired: 'signed_out',
  refresh_token_not_found: 'signed_out',
  refresh_token_already_used: 'signed_out',
  user_not_found: 'signed_out',
};

/** ตาม PostgREST: ไม่มีสถานะ HTTP แปลว่าไปไม่ถึงเซิร์ฟเวอร์ */
interface ServerError {
  code?: string;
  status?: number;
  message?: string;
}

export function problemOf(error: unknown): CloudProblem {
  if (error instanceof CloudError) return error.problem;
  if (error instanceof CloudOffError) return 'not_configured';
  if (error instanceof ConsentRequiredError) return 'consent';
  if (isAuthError(error)) {
    if (error.name === 'AuthSessionMissingError' || error.name === 'AuthRefreshDiscardedError') return 'signed_out';
    if (error.name === 'AuthRetryableFetchError') return error.status && error.status >= 500 ? 'server' : 'offline';
    return FROM_AUTH[error.code ?? ''] ?? (error.status === 429 ? 'too_many' : 'server');
  }
  const e = error as ServerError;
  if (e.message === 'consent_required') return 'consent';
  if (/network request failed|fetch failed|failed to fetch|timed? ?out/i.test(e.message ?? '')) return 'offline';
  if (e.status === 401 || e.code === 'PGRST301' || e.code === 'PGRST303') return 'signed_out';
  return 'server';
}

type Answer = { data: unknown; error: unknown };

/** ใช้กับผลของไลบรารีที่คืน { data, error } แทนการโยนข้อผิดพลาด */
export function orThrow<R extends Answer>(result: R): Extract<R, { error: null }>['data'] {
  if (result.error) throw new CloudError(problemOf(result.error));
  return result.data as Extract<R, { error: null }>['data'];
}
