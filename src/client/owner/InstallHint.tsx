import { Menu, Share, SquarePlus, X } from 'lucide-react';
import { useState } from 'react';
import { useCopy } from '../i18n';
import { askInstall, hideInstall, useInstall } from '../install';
import { Sheet } from '../Sheet';

/** Offers to put Bon on the home screen, until it is there or the owner doesn't want it. */
export function InstallHint() {
  const { t } = useCopy();
  const [open, setOpen] = useState(false);
  const install = useInstall();
  if (!install) return null;
  const steps = [
    { icon: Menu, text: t.installMenu },
    { icon: Share, text: t.installShare },
    { icon: SquarePlus, text: t.installAdd },
  ];
  return (
    <div className="install">
      <button type="button" onClick={() => (install === 'ask' ? askInstall() : setOpen(true))}>
        <img src="/icon-192.png" alt="" width={36} height={36} />
        {t.install}
      </button>
      <button type="button" className="icon-btn" aria-label={t.close} onClick={hideInstall}>
        <X size={18} />
      </button>
      {open && (
        <Sheet title={t.install} onClose={() => setOpen(false)}>
          <ol className="install-steps">
            {steps.map(({ icon: Icon, text }) => (
              <li key={text}>
                <Icon size={22} aria-hidden />
                {text}
              </li>
            ))}
          </ol>
        </Sheet>
      )}
    </div>
  );
}
