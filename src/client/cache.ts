import type { QueryClient, QueryKey } from '@tanstack/react-query';
import type { BonView } from '../shared/api';

export const POLL = 3000;

/** Shows the server's answer to a change. A poll that started earlier must not overwrite it. */
export async function putBon(client: QueryClient, key: QueryKey, bon: BonView) {
  await client.cancelQueries({ queryKey: key });
  client.setQueryData(key, bon);
}
