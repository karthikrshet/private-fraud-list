export type ErrorCode =
  | 'INVALID_IDENTIFIER'
  | 'INVALID_REQUEST'
  | 'INVALID_NETWORK'
  | 'BAD_SHARE'
  | 'NOT_ENOUGH_HOLDERS'
  | 'NOT_AUTHENTIC'
  | 'QUOTA_EXCEEDED'
  | 'STALE_LIST'
  | 'OLD_LIST';

export class FraudListError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = 'FraudListError';
    this.code = code;
  }
}
