"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { QrewIcon } from "@/components/ui/Icons";
import { resolveRoute } from "@/lib/route-resolver";
import { parseRouteFromPathname } from "@/lib/routes";
import { resolveChatbotConfig, respondToPrompt } from "./chatbot-config";

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
}

interface ChatSessionState {
  open: boolean;
  messages: ChatMessage[];
  typing: boolean;
}

const DEFAULT_SESSION: ChatSessionState = {
  open: false,
  messages: [],
  typing: false,
};

export function QrewChatbot() {
  const pathname = usePathname() || "/";
  const parsedRoute = useMemo(() => parseRouteFromPathname(pathname), [pathname]);
  const { store } = useQrewStore();
  const resolution = resolveRoute(store.data, parsedRoute);
  const officeId = resolution.found ? resolution.ids.officeId : undefined;
  const config = useMemo(
    () => resolveChatbotConfig(parsedRoute, officeId),
    [parsedRoute, officeId]
  );

  const [sessions, setSessions] = useState<Record<string, ChatSessionState>>({});
  const [inputValue, setInputValue] = useState("");
  const [launcherPos, setLauncherPos] = useState<{ left: number; top: number } | null>(null);
  const [windowPos, setWindowPos] = useState<{ left: number; top: number } | null>(null);

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const messagesRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const draggedRef = useRef(false);
  const timersRef = useRef<Record<string, number>>({});

  const activeId = config?.id || "";
  const activeSession = (activeId && sessions[activeId]) || DEFAULT_SESSION;

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      Object.values(timers).forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const clampLauncher = useCallback((left: number, top: number) => {
    const margin = 12;
    const width = buttonRef.current?.offsetWidth || 56;
    const height = buttonRef.current?.offsetHeight || 56;
    const maxLeft = Math.max(margin, window.innerWidth - width - margin);
    const maxTop = Math.max(margin, window.innerHeight - height - margin);
    setLauncherPos({
      left: Math.max(margin, Math.min(left, maxLeft)),
      top: Math.max(margin, Math.min(top, maxTop)),
    });
  }, []);

  const positionWindow = useCallback(
    (anchor?: DOMRect | { left: number; top: number; right: number; bottom: number }) => {
      if (typeof window === "undefined") return;
      if (window.matchMedia("(max-width: 640px)").matches) {
        setWindowPos(null);
        return;
      }

      const btnRect = buttonRef.current?.getBoundingClientRect();
      const baseAnchor =
        anchor ||
        (btnRect && btnRect.width ? btnRect : null) ||
        (() => {
          const margin = 24;
          const size = 56;
          const left = launcherPos ? launcherPos.left : window.innerWidth - size - margin;
          const top = launcherPos ? launcherPos.top : window.innerHeight - size - margin;
          return { left, top, right: left + size, bottom: top + size };
        })();

      const panelRect = panelRef.current?.getBoundingClientRect();
      const panelWidth = panelRect?.width || 376;
      const panelHeight = panelRect?.height || 520;
      const margin = 12;
      const left =
        baseAnchor.left + panelWidth <= window.innerWidth - margin
          ? baseAnchor.left
          : baseAnchor.right - panelWidth;
      const top =
        baseAnchor.top + panelHeight <= window.innerHeight - margin
          ? baseAnchor.top
          : baseAnchor.bottom - panelHeight;

      setWindowPos({
        left: Math.max(margin, Math.min(left, window.innerWidth - panelWidth - margin)),
        top: Math.max(margin, Math.min(top, window.innerHeight - panelHeight - margin)),
      });
    },
    [launcherPos]
  );

  useEffect(() => {
    if (activeSession.open) {
      const raf = window.requestAnimationFrame(() => {
        positionWindow();
        inputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [activeSession.open, positionWindow]);

  useEffect(() => {
    if (messagesRef.current) {
      messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
    }
  }, [activeSession.messages.length, activeSession.typing, activeSession.open]);

  useEffect(() => {
    const onResize = () => {
      if (!config) return;
      if (launcherPos) {
        clampLauncher(launcherPos.left, launcherPos.top);
      }
      if (activeSession.open) {
        positionWindow();
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [config, launcherPos, activeSession.open, clampLauncher, positionWindow]);

  if (!config) return null;

  const updateSession = (id: string, updater: (prev: ChatSessionState) => ChatSessionState) => {
    setSessions((prev) => {
      const current = prev[id] || DEFAULT_SESSION;
      return { ...prev, [id]: updater(current) };
    });
  };

  const sendMessage = (rawText: string) => {
    const text = rawText.trim();
    if (!text || !activeId) return;
    const targetId = activeId;

    updateSession(targetId, (prev) => ({
      ...prev,
      messages: [...prev.messages, { role: "user", text }],
      typing: true,
    }));
    setInputValue("");

    if (timersRef.current[targetId]) {
      window.clearTimeout(timersRef.current[targetId]);
    }
    timersRef.current[targetId] = window.setTimeout(() => {
      const reply = respondToPrompt(text);
      updateSession(targetId, (prev) => ({
        ...prev,
        typing: false,
        messages: [...prev.messages, { role: "assistant", text: reply }],
      }));
      delete timersRef.current[targetId];
    }, 650);
  };

  const handleOpen = () => {
    if (draggedRef.current) {
      draggedRef.current = false;
      return;
    }
    const anchor = buttonRef.current?.getBoundingClientRect();
    updateSession(activeId, (prev) => ({ ...prev, open: true }));
    if (anchor) {
      window.requestAnimationFrame(() => positionWindow(anchor));
    }
  };

  const handleClose = () => {
    updateSession(activeId, (prev) => ({ ...prev, open: false }));
  };

  const handleClear = () => {
    if (timersRef.current[activeId]) {
      window.clearTimeout(timersRef.current[activeId]);
      delete timersRef.current[activeId];
    }
    updateSession(activeId, (prev) => ({ ...prev, messages: [], typing: false }));
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || activeSession.open) return;
    const button = event.currentTarget;
    const rect = button.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    let moved = false;
    button.setPointerCapture(event.pointerId);

    const onMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      moved = true;
      draggedRef.current = true;
      clampLauncher(rect.left + dx, rect.top + dy);
    };

    const onEnd = () => {
      button.removeEventListener("pointermove", onMove);
      button.removeEventListener("pointerup", onEnd);
      button.removeEventListener("pointercancel", onEnd);
    };

    button.addEventListener("pointermove", onMove);
    button.addEventListener("pointerup", onEnd);
    button.addEventListener("pointercancel", onEnd);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!event.altKey || !event.key.startsWith("Arrow")) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const step = event.shiftKey ? 40 : 16;
    const left =
      rect.left + (event.key === "ArrowRight" ? step : event.key === "ArrowLeft" ? -step : 0);
    const top =
      rect.top + (event.key === "ArrowDown" ? step : event.key === "ArrowUp" ? -step : 0);
    clampLauncher(left, top);
  };

  const rootStyle: React.CSSProperties | undefined = launcherPos
    ? { left: `${launcherPos.left}px`, top: `${launcherPos.top}px`, right: "auto", bottom: "auto" }
    : undefined;

  const windowStyle: React.CSSProperties | undefined = windowPos
    ? {
        position: "fixed",
        left: `${windowPos.left}px`,
        top: `${windowPos.top}px`,
        right: "auto",
        bottom: "auto",
      }
    : undefined;

  const chatSvg = (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" />
      <path d="M8 10h.01" />
      <path d="M12 10h.01" />
      <path d="M16 10h.01" />
    </svg>
  );

  return (
    <div
      id="qrew-chatbot"
      className={`qrew-chatbot${activeSession.open ? " is-open" : ""}`}
      aria-live="polite"
      style={rootStyle}
    >
      <button
        ref={buttonRef}
        type="button"
        className="qrew-chatbot-button"
        aria-label={`Open ${config.name}`}
        aria-expanded={activeSession.open}
        title="Drag to move or click to open"
        onClick={handleOpen}
        onPointerDown={handlePointerDown}
        onKeyDown={handleKeyDown}
      >
        {chatSvg}
      </button>

      <section
        ref={panelRef}
        className="qrew-chatbot-window"
        role="dialog"
        aria-label={config.name}
        aria-modal="false"
        style={windowStyle}
      >
        <header className="qrew-chatbot-header">
          <div className="qrew-chatbot-avatar">{chatSvg}</div>
          <div className="qrew-chatbot-heading">
            <span className="qrew-chatbot-name">{config.name}</span>
            <span className="qrew-chatbot-status">
              <span className="qrew-chatbot-status-dot" />
              Online
            </span>
          </div>
          <div className="qrew-chatbot-header-actions">
            <button
              type="button"
              className="qrew-chatbot-icon-btn"
              aria-label="Close chat"
              title="Close"
              onClick={handleClose}
            >
              <QrewIcon name="close" />
            </button>
          </div>
        </header>

        <div ref={messagesRef} className="qrew-chatbot-messages" aria-live="polite">
          {activeSession.messages.length > 0 ? (
            activeSession.messages.map((message, index) => (
              <div key={index} className={`qrew-chatbot-message ${message.role}`}>
                {message.text}
              </div>
            ))
          ) : (
            <div className="qrew-chatbot-welcome">
              <div className="qrew-chatbot-message assistant">{config.welcome}</div>
            </div>
          )}

          {activeSession.messages.length === 0 ? (
            <div className="qrew-chatbot-prompts">
              {config.prompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="qrew-chatbot-prompt"
                  onClick={() => sendMessage(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>
          ) : null}

          <div className="qrew-chatbot-typing-slot">
            {activeSession.typing ? (
              <div className="qrew-chatbot-typing" aria-label="Assistant is typing">
                <span />
                <span />
                <span />
              </div>
            ) : null}
          </div>
        </div>

        <footer className="qrew-chatbot-footer">
          <button
            type="button"
            className="qrew-chatbot-clear"
            onClick={handleClear}
          >
            Clear conversation
          </button>
          <form
            className="qrew-chatbot-form"
            onSubmit={(event) => {
              event.preventDefault();
              sendMessage(inputValue);
            }}
          >
            <input
              ref={inputRef}
              className="qrew-chatbot-input"
              type="text"
              maxLength={500}
              autoComplete="off"
              aria-label={`Message ${config.name}`}
              placeholder="Ask a question"
              value={inputValue}
              onChange={(event) => setInputValue(event.target.value)}
            />
            <button type="submit" className="qrew-chatbot-send" aria-label="Send message">
              <QrewIcon name="arrowRight" />
            </button>
          </form>
        </footer>
      </section>
    </div>
  );
}
