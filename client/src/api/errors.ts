/** Thrown by the api with words the caregiver may read. */
export class ApiError extends Error {}

/** No answer came: the device is offline, or the server is. */
export class UnreachableError extends ApiError {
  constructor(cause: unknown) {
    super('The server cannot be reached. Check your connection and try again.', { cause });
  }
}

/** The server answered, and said no. */
export class RefusedError extends ApiError {
  readonly status: number;

  constructor(status: number, words = 'Something went wrong. Try again.') {
    super(words);
    this.status = status;
  }
}
