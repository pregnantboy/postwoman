// The unlock page's words (UX-71 unlock.html), from the api's answers (SA-66 §6.1).

/** "4:27 pm SGT": the lock's end, in Singapore time whatever the device's zone. */
export function sgtTime(at: number): string {
  const t = new Intl.DateTimeFormat('en-SG', { timeZone: 'Asia/Singapore', hour: 'numeric', minute: '2-digit', hour12: true }).format(at);
  return `${t.replace(/\s*([ap])\.?m\.?$/i, (_, m: string) => ` ${m.toLowerCase()}m`)} SGT`;
}

export type Answer =
  | { state: 'wrong'; error: string }
  | { state: 'locked'; error: string; retryAt: number }
  | { state: 'rate'; error: string }
  /** Offline or a server fault: nothing says the password was wrong. */
  | { state: 'error'; error: string }
  | { state: 'notfound' };

/** What a refused unlock or kdf means for the citizen; `body` is the api's JSON error. */
export function answerFor(status: number, body: { code?: string; triesLeft?: number; retryAt?: number }): Answer {
  if (status === 404) return { state: 'notfound' };
  if (body.code === 'locked' && body.retryAt) return { state: 'locked', error: `Too many wrong tries. Try again after ${sgtTime(body.retryAt)}.`, retryAt: body.retryAt };
  if (status === 429) return { state: 'rate', error: 'Too many tries from your network. Wait a few minutes, then try again.' };
  if (body.code === 'wrong_password') {
    const n = body.triesLeft ?? 0;
    return { state: 'wrong', error: `That password didn’t work. You have ${n} more ${n === 1 ? 'try' : 'tries'}.` };
  }
  return { state: 'error', error: 'The message couldn’t be opened. Check your connection, then try again.' };
}
