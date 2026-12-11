import Link from "next/link";
import { SignOutButton } from "./sign-out-button";
import { getMessages, translate, type Locale } from "@/lib/i18n";

export function AccountChrome({
  locale,
  children,
  homeHref = "/",
}: {
  locale: Locale;
  children: React.ReactNode;
  homeHref?: string;
}) {
  const messages = getMessages(locale);
  return (
    <div className="account-screen">
      <header className="account-bar">
        <Link href={homeHref} className="brand-name">
          {translate(messages, "app.name")}
        </Link>
        <div className="row">
          <Link className="btn btn-ghost btn-sm" href="/account">
            {translate(messages, "account.title")}
          </Link>
          <SignOutButton className="btn btn-secondary btn-sm" />
        </div>
      </header>
      <div className="account-body">{children}</div>
    </div>
  );
}
