/** Thrown by an adapter when a store serves a captcha or refuses the request. */
export class BlockedError extends Error {
  constructor(message = 'Store blocked the request') {
    super(message);
    this.name = 'BlockedError';
  }
}

/** HTTP statuses that mean the store is refusing automated requests. */
export function isBlockedStatus(status: number): boolean {
  return status === 403 || status === 429 || status === 503;
}
