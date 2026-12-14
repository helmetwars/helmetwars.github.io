import { useEffect, useState } from 'react';
import { ping } from '../game/networking/session';

/** Frames per second, ping (online only) and your name, top left, on every screen. */
export function Fps({ name }: { name: string }) {
  const [fps, setFps] = useState(0);
  useEffect(() => {
    let frames = 0;
    let since = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      frames++;
      if (now - since >= 500) {
        setFps(Math.round((frames * 1000) / (now - since)));
        frames = 0;
        since = now;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div className="fps" aria-label="Frames per second and player name">
      {fps} FPS · {ping.ms === null ? 'ping --' : `${ping.ms} ms`} · {name}
    </div>
  );
}

/** Ping alone, for online play with the FPS bar off. Nothing shows without a connection. */
export function Ping() {
  const [ms, setMs] = useState(ping.ms);
  useEffect(() => {
    const timer = setInterval(() => setMs(ping.ms), 1000);
    return () => clearInterval(timer);
  }, []);
  return ms === null ? null : <p className="fps">{ms} ms</p>;
}
