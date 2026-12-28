import { useQueryClient } from '@tanstack/react-query';
import type { BonView, Me } from '../../shared/api';
import { present } from '../../shared/way-formats';
import { currencyOf, isSingleUseLink, type PaymentMethod } from '../../shared/ways';
import { api } from '../api';
import { putBon } from '../cache';
import { useCopy } from '../i18n';
import { useFail, useToast } from '../toasts';

export function usePaymentMethods(me: Me, bon?: BonView) {
  const { t } = useCopy();
  const fail = useFail();
  const toast = useToast();
  const client = useQueryClient();
  const attempt = async (change: () => Promise<unknown>) => {
    try {
      await change();
      return true;
    } catch (e) {
      fail(e);
      return false;
    }
  };
  const savePaymentMethods = async (ways: PaymentMethod[]) => {
    client.setQueryData(['me'], await api<Me>('/api/me', 'PUT', { ways }));
    void client.invalidateQueries({ queryKey: ['bon'] });
  };
  const saveOwnLink = async (payUrl: string) => {
    if (!bon) throw new Error('A single-use link needs a bill');
    const changed = await api<BonView>(`/api/bons/${bon.id}/pay-url`, 'PUT', { payUrl });
    await putBon(client, ['bon', changed.id], changed);
  };

  const addMethod = (way: PaymentMethod) =>
    attempt(() =>
      isSingleUseLink(way) ? saveOwnLink(way.value) : savePaymentMethods([...me.ways, way]),
    );
  const rows = [
    ...(bon?.payUrl
      ? [
          {
            way: present({ kind: 'link', value: bon.payUrl, name: '' }),
            note: t.onlyThisBon,
            remove: () => saveOwnLink(''),
            undo: () => saveOwnLink(bon.payUrl),
          },
        ]
      : []),
    ...me.ways.map((own) => ({
      way: present(own),
      note: me.currencies.length > 1 ? currencyOf(own) : undefined,
      remove: () => savePaymentMethods(me.ways.filter((x) => x !== own)),
      undo: () => savePaymentMethods(me.ways),
    })),
  ];

  const removeMethod = async ({ remove, undo }: (typeof rows)[number]) => {
    if (await attempt(remove)) toast(t.removed, { label: t.undo, run: () => void attempt(undo) });
  };
  return { rows, addMethod, removeMethod };
}
