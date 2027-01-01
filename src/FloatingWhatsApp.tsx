import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

const CHANNEL_URL = "https://whatsapp.com/channel/0029VbEE2Ik6mYPU06mQnA1m";

export default function FloatingWhatsApp() {
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const [hidden, setHidden] = useState(false);
  const drag = useRef({ active: false, moved: false, offsetX: 0, offsetY: 0 });

  function onPointerDown(event: ReactPointerEvent<HTMLAnchorElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    drag.current = {
      active: true,
      moved: false,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setPosition({ left: rect.left, top: rect.top });
  }

  function onPointerMove(event: React.PointerEvent<HTMLAnchorElement>) {
    if (!drag.current.active) return;
    const nextLeft = Math.max(8, Math.min(window.innerWidth - 64, event.clientX - drag.current.offsetX));
    const nextTop = Math.max(56, Math.min(window.innerHeight - 76, event.clientY - drag.current.offsetY));
    if (Math.abs(nextLeft - (position?.left ?? nextLeft)) > 2 || Math.abs(nextTop - (position?.top ?? nextTop)) > 2) {
      drag.current.moved = true;
    }
    setPosition({ left: nextLeft, top: nextTop });
  }

  function onPointerUp(event: React.PointerEvent<HTMLAnchorElement>) {
    drag.current.active = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (drag.current.moved) {
      window.setTimeout(() => { drag.current.moved = false; }, 180);
    }
  }

  if (hidden) return null;

  return (
    <div className="fp-whatsapp-wrap">
    <a
      className={`fp-whatsapp-float${position ? " is-positioned" : ""}`}
      href={CHANNEL_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Join the ScholarStep WhatsApp channel"
      title="Join our WhatsApp channel"
      style={position ? { left: position.left, top: position.top } : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClick={event => { if (drag.current.moved) event.preventDefault(); }}
    >
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path fill="currentColor" d="M16.02 3.2A12.7 12.7 0 0 0 5.1 22.4L3.3 29l6.8-1.8A12.7 12.7 0 1 0 16.02 3.2Zm0 23.1c-1.9 0-3.7-.5-5.3-1.5l-.4-.2-4 .0 1.1-3.9-.3-.4a10.4 10.4 0 1 1 8.9 6Zm5.7-7.8c-.3-.2-1.8-.9-2.1-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.3-.5-2.5-1.6-.9-.8-1.6-1.8-1.8-2.1-.2-.3 0-.5.1-.6l.5-.6c.2-.2.2-.3.3-.5.1-.2 0-.4 0-.5-.1-.2-.7-1.7-1-2.3-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1.1 1.1-1.1 2.6s1.1 3 1.3 3.2c.2.2 2.2 3.4 5.4 4.8.8.3 1.4.5 1.9.6.8.2 1.5.2 2.1.1.6-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4-.1-.1-.3-.2-.6-.4Z"/>
      </svg>
      <span className="fp-whatsapp-tooltip">Join our WhatsApp channel</span>
    </a>
    <button type="button" className="fp-whatsapp-hide" aria-label="Hide WhatsApp shortcut" title="Hide WhatsApp shortcut" onClick={() => setHidden(true)}>×</button>
    </div>
  );
}
