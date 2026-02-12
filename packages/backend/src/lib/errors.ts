import type { ErrorCode } from '@syntra/shared';

export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 500,
    public readonly code: string = 'INTERNAL_ERROR',
    public readonly nextActions?: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
