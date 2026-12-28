import { Camera, ClipboardPaste, Coins, FileImage, Keyboard } from 'lucide-react';
import { useState } from 'react';
import { type Parsed, parseText } from '../../shared/parse-receipt';
import { useCopy } from '../i18n';
import { Sheet } from '../Sheet';
import { Paper, Rule } from '../ui';
import { PhotoButton } from './PhotoButton';
import { Steps } from './Steps';
import type { Photos } from './usePhotos';

/** Phones and tablets; on a computer the camera button would only open the same file window. */
const hasCamera = matchMedia('(pointer: coarse)').matches;

/** Where the bon comes from: a photo, pasted text, typing, or just an amount. */
export function SourceStep(props: {
  photos: Photos;
  steps: number;
  canRead: boolean;
  onRead: (read: Parsed) => void;
  onType: () => void;
  onAmount: () => void;
}) {
  const { t } = useCopy();
  const [pasting, setPasting] = useState(false);
  const icon = { size: 30, strokeWidth: 1.6, 'aria-hidden': true };
  return (
    <Paper>
      <header className="head">
        <Steps step={0} count={props.steps} />
        <h1>{t.newBon}</h1>
      </header>
      <Rule />
      {props.photos.reading ? (
        <p className="lead reading" role="status">
          {t.reading}
        </p>
      ) : (
        <div className="sources">
          {props.canRead && hasCamera && (
            <PhotoButton photos={props.photos} canRead camera className="wide">
              <Camera {...icon} />
              {t.takePhoto}
            </PhotoButton>
          )}
          <PhotoButton photos={props.photos} canRead={props.canRead}>
            <FileImage {...icon} />
            {props.canRead ? t.photoOrPdf : 'PDF'}
          </PhotoButton>
          <button type="button" onClick={() => setPasting(true)}>
            <ClipboardPaste {...icon} />
            {t.pasteText}
          </button>
          <button type="button" onClick={props.onType}>
            <Keyboard {...icon} />
            {t.typeIt}
          </button>
          <button type="button" onClick={props.onAmount}>
            <Coins {...icon} />
            {t.justTotal}
          </button>
        </div>
      )}
      {pasting && (
        <PasteSheet
          onClose={() => setPasting(false)}
          onPaste={(text) => {
            setPasting(false);
            props.onRead(parseText(text));
          }}
        />
      )}
    </Paper>
  );
}

function PasteSheet(props: { onClose: () => void; onPaste: (text: string) => void }) {
  const { t } = useCopy();
  const [text, setText] = useState('');
  return (
    <Sheet title={t.pasteText} onClose={props.onClose}>
      <textarea
        className="field"
        rows={8}
        aria-label={t.pasteHere}
        placeholder={t.pasteHere}
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoFocus
      />
      <div className="row">
        <button type="button" className="plain" onClick={props.onClose}>
          {t.cancel}
        </button>
        <button
          type="button"
          className="primary grow"
          disabled={!text.trim()}
          onClick={() => props.onPaste(text)}
        >
          {t.read}
        </button>
      </div>
    </Sheet>
  );
}
