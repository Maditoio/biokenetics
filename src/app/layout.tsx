import type { Metadata } from "next";
import { readPreferences } from "@/lib/preferences";
import { getMessages } from "@/lib/i18n";
import { MessagesProvider } from "@/components/messages";
import "./globals.css";

export const metadata: Metadata = {
  title: "Practice records",
  description: "Staff records for biokinetics practices",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const prefs = await readPreferences();
  const messages = getMessages(prefs.locale);
  const themeScript = `
    (function(){
      var theme = ${JSON.stringify(prefs.theme)};
      var resolved = theme === "system"
        ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
        : theme;
      document.documentElement.dataset.theme = resolved;
      document.documentElement.dataset.font = ${JSON.stringify(prefs.font)};
    })();
  `;
  return (
    <html lang={prefs.locale} data-theme={prefs.theme === "dark" ? "dark" : "light"} data-font={prefs.font} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <MessagesProvider messages={messages}>{children}</MessagesProvider>
      </body>
    </html>
  );
}
