import { useState } from 'react';

/** Change this when there is something new to announce, and the card shows once more. */
const NEWS = 'winter-2026';
const KEY = 'helmet-wars:whats-new';

const seen = () => {
  try {
    return localStorage.getItem(KEY) === NEWS;
  } catch {
    return false;
  }
};

/** A small card on the home page, shown once in this browser. */
export function WhatsNew({ more }: { more(): void }) {
  const [closed, setClosed] = useState(seen);
  if (closed) return null;
  const close = () => {
    try {
      localStorage.setItem(KEY, NEWS);
    } catch {
      // Private browsing: it shows again next time.
    }
    setClosed(true);
  };
  return (
    <div className="name-first whats-new" role="dialog" aria-modal="true" aria-labelledby="whats-new-title">
      <div>
        <h2 id="whats-new-title" className="display">
          Here's what's new
        </h2>
        <ul>
          <li>
            <b>Helmet Heist:</b> steal fallen helmets and bank them.
          </li>
          <li>
            <b>Season 2:</b> a new battle pass and winter looks.
          </li>
          <li>
            <b>New abilities:</b> Mend, Rush and Leap.
          </li>
          <li>
            <b>Christmas:</b> the yards are decorated.
          </li>
        </ul>
        <button className="primary display" autoFocus onClick={close}>
          Got it
        </button>
        <button
          className="all"
          onClick={() => {
            close();
            more();
          }}
        >
          See everything
        </button>
      </div>
    </div>
  );
}
