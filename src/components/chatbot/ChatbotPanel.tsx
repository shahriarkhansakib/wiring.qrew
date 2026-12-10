"use client";

import React from "react";
import { Button, Input, QrewIcon } from "@/components/ui";
import styles from "./QrewChatbot.module.css";

export interface ChatMessage {
  role: "user" | "assistant";
  text: string;
}

export function ChatbotPanel({
  panelRef,
  messagesRef,
  name,
  welcome,
  prompts,
  messages,
  typing,
  inputValue,
  windowPos,
  chatSvg,
  onInputChange,
  onSendMessage,
  onClear,
  onClose,
}: {
  panelRef: React.RefObject<HTMLElement | null>;
  messagesRef: React.RefObject<HTMLDivElement | null>;
  name: string;
  welcome: string;
  prompts: string[];
  messages: ChatMessage[];
  typing: boolean;
  inputValue: string;
  windowPos: { left: number; top: number } | null;
  chatSvg: React.ReactNode;
  onInputChange: (value: string) => void;
  onSendMessage: (text: string) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  return (
    <section
      ref={panelRef}
      className={styles.window}
      role="dialog"
      aria-label={name}
      aria-modal="false"
      style={{
        "--local-left": windowPos ? `${windowPos.left}px` : undefined,
        "--local-top": windowPos ? `${windowPos.top}px` : undefined,
        "--local-right": windowPos ? "auto" : undefined,
        "--local-bottom": windowPos ? "auto" : undefined,
      }}
    >
      <header className={styles.header}>
        <div className={styles.avatar}>{chatSvg}</div>
        <div className={styles.heading}>
          <span className={styles.name}>{name}</span>
          <span className={styles.status}>
            <span className={styles.statusDot} />
            Online
          </span>
        </div>
        <div className={styles.headerActions}>
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            className={styles.iconBtn}
            aria-label="Close chat"
            title="Close"
            onClick={onClose}
          >
            <QrewIcon name="close" />
          </Button>
        </div>
      </header>

      <div ref={messagesRef} className={styles.messages} aria-live="polite">
        {messages.length > 0 ? (
          messages.map((message, index) => (
            <div
              key={index}
              className={`${styles.message} ${
                message.role === "user" ? styles.messageUser : styles.messageAssistant
              }`}
            >
              {message.text}
            </div>
          ))
        ) : (
          <div className={styles.welcome}>
            <div className={`${styles.message} ${styles.messageAssistant}`}>{welcome}</div>
          </div>
        )}

        {messages.length === 0 ? (
          <div className={styles.prompts}>
            {prompts.map((prompt) => (
              <Button
                key={prompt}
                size="sm"
                variant="ghost"
                className={styles.prompt}
                onClick={() => onSendMessage(prompt)}
              >
                {prompt}
              </Button>
            ))}
          </div>
        ) : null}

        <div>
          {typing ? (
            <div className={styles.typing} aria-label="Assistant is typing">
              <span />
              <span />
              <span />
            </div>
          ) : null}
        </div>
      </div>

      <footer className={styles.footer}>
        <Button size="sm" variant="ghost" className={styles.clearBtn} onClick={onClear}>
          Clear conversation
        </Button>
        <form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            onSendMessage(inputValue);
          }}
        >
          <div className={styles.inputWrap}>
            <Input
              type="text"
              size="md"
              maxLength={500}
              autoComplete="off"
              aria-label={`Message ${name}`}
              placeholder="Ask a question"
              value={inputValue}
              onChange={(event) => onInputChange(event.target.value)}
            />
          </div>
          <Button
            type="submit"
            variant="primary"
            iconOnly
            className={styles.sendBtn}
            aria-label="Send message"
          >
            <QrewIcon name="arrowRight" />
          </Button>
        </form>
      </footer>
    </section>
  );
}
