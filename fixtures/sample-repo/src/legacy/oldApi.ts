/** Frozen. The generated check bans importing this module and naming OldClient. */
export class OldClient {
  constructor(readonly baseUrl: string) {}
}

export function legacyFetch(url: string): Promise<string> {
  return Promise.resolve(url);
}
