import versions from '../../data/versions.json';

interface Entry {
  date: string;
  title: string;
  notes: string[];
}

/** What changed, written for players, newest first. Edited by hand in data/versions.json. */
export function VersionsPage() {
  const entries = versions as Entry[];
  return (
    <div className="room-page versions">
      <header>
        <h1 className="display">Versions</h1>
      </header>
      <p className="board-note">What is new, newest first.</p>
      {entries.map((entry) => (
        <section key={entry.date} className="versions-section">
          <h2 className="display versions-title">{entry.title}</h2>
          <p className="change-date">{entry.date}</p>
          <ul className="patch-notes">
            {entry.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
