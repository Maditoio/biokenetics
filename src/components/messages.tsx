"use client";

import { createContext, useContext } from "react";
import { translate, type Messages } from "@/lib/i18n";

const MessagesContext = createContext<Messages | null>(null);

export function MessagesProvider({ messages, children }: { messages: Messages; children: React.ReactNode }) {
  return <MessagesContext.Provider value={messages}>{children}</MessagesContext.Provider>;
}

export function useMessages() {
  const messages = useContext(MessagesContext);
  if (!messages) throw new Error("Messages provider missing");
  return messages;
}

export function useT() {
  const messages = useMessages();
  return (key: string, vars?: Record<string, string | number>) => translate(messages, key, vars);
}
