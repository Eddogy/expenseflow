import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Icon } from '../components/Icon.tsx';
import { changeWayOut } from '../lib/leave.ts';

// The page of the bank. With a real server the browser simply goes to it and comes back.

const base = import.meta.env.BASE_URL;

export function BankFrame() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [address, setAddress] = useState<string | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => changeWayOut(setAddress), []);
  useEffect(() => {
    if (address !== null) dialog.current?.showModal();
  }, [address]);

  if (address === null) return null;

  /** The bank has sent the person back to a page of ExpenseFlow: the frame closes and that page opens here. */
  const onLoad = () => {
    const place = frame.current?.contentWindow?.location;
    if (place === undefined || !place.pathname.startsWith(base) || place.pathname.startsWith(`${base}bank/`)) return;
    setAddress(null);
    void navigate(place.pathname.slice(base.length - 1) + place.search);
  };

  return (
    <dialog ref={dialog} className="demo-bank" aria-label={t('The page of the bank')} onClose={() => setAddress(null)}>
      <div className="demo-bank-head">
        <span>{t('Now you are at the bank. After confirming you will come back by yourself.')}</span>
        <button type="button" className="icon-button" aria-label={t('Close')} onClick={() => dialog.current?.close()}>
          <Icon name="close" />
        </button>
      </div>
      <iframe ref={frame} title={t('The page of the bank')} src={address} onLoad={onLoad} />
    </dialog>
  );
}
