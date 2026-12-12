/** Shown when the browser will not start 3D: what happened and how to turn it on. */
export function NoGraphics({ close }: { close(): void }) {
  return (
    <div className="closer no3d">
      <div className="panel no3d-card" role="alertdialog" aria-labelledby="no3d-title">
        <h2 id="no3d-title" className="display">
          3D graphics are blocked
        </h2>
        <p>Helmet Wars needs your browser's 3D graphics, and they would not start. The menus still work, but you cannot play.</p>
        <ul>
          <li>Chrome or Edge: Settings, System, turn on "Use graphics acceleration when available", then restart the browser.</li>
          <li>Firefox: Settings, General, Performance, turn on hardware acceleration.</li>
          <li>Safari: update macOS and Safari, then reload.</li>
          <li>On a school or work computer it may be switched off for you. Try another browser or device.</li>
        </ul>
        <div>
          <button className="primary display" onClick={() => window.location.reload()}>
            Reload
          </button>
          <button className="secondary display" onClick={close}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
