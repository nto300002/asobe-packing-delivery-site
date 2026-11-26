import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "封入・納品管理",
  description: "カード封入から納品まで、番号別の数量を管理します。",
  other: {
    "codex-preview": "development",
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body className="antialiased">{children}<script defer src="/idle-session.js" /></body>
    </html>
  );
}
