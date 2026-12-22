"use client";

import { useClientHost } from "@/api";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { API_MODE, type ApiMode } from "@/api/config";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { Button } from "@/components/ui";
import { resolveRoute } from "@/lib/route-resolver";
import { parseRouteFromPathname } from "@/lib/routes";
import { resolveChatbotConfig, respondToPrompt } from "./chatbot-config";
import { ChatbotPanel, type ChatMessage } from "./ChatbotPanel";
import styles from "./QrewChatbot.module.css";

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

export function isChatbotEnabled(mode: ApiMode = API_MODE): boolean {
  return mode !== "http";
}

export function QrewChatbot() {
  const host = useClientHost();
  // The assistant is Qrew's own: a client address never shows it.
  if (!isChatbotEnabled() || host.kind !== "qrew") return null;
  return <QrewChatbotInner />;
}

function QrewChatbotInner() {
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
        panelRef.current?.querySelector("input")?.focus();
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
      if (launcherPos) clampLauncher(launcherPos.left, launcherPos.top);
      if (activeSession.open) positionWindow();
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [config, launcherPos, activeSession.open, clampLauncher, positionWindow]);

  if (!config) return null;

  const updateSession = (id: string, updater: (prev: ChatSessionState) => ChatSessionState) => {
    setSessions((prev) => ({
      ...prev,
      [id]: updater(prev[id] || DEFAULT_SESSION),
    }));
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
      className={`${styles.chatbot}${activeSession.open ? ` ${styles.isOpen}` : ""}`}
      aria-live="polite"
      style={{
        "--local-left": launcherPos ? `${launcherPos.left}px` : undefined,
        "--local-top": launcherPos ? `${launcherPos.top}px` : undefined,
        "--local-right": launcherPos ? "auto" : undefined,
        "--local-bottom": launcherPos ? "auto" : undefined,
      }}
    >
      <Button
        ref={buttonRef}
        variant="primary"
        iconOnly
        className={styles.launcherButton}
        aria-label={`Open ${config.name}`}
        aria-expanded={activeSession.open}
        title="Drag to move or click to open"
        onClick={handleOpen}
        onPointerDown={handlePointerDown}
        onKeyDown={handleKeyDown}
      >
        {chatSvg}
      </Button>

      <ChatbotPanel
        panelRef={panelRef}
        messagesRef={messagesRef}
        name={config.name}
        welcome={config.welcome}
        prompts={config.prompts}
        messages={activeSession.messages}
        typing={activeSession.typing}
        inputValue={inputValue}
        windowPos={windowPos}
        chatSvg={chatSvg}
        onInputChange={setInputValue}
        onSendMessage={sendMessage}
        onClear={handleClear}
        onClose={handleClose}
      />
    </div>
  );
}
