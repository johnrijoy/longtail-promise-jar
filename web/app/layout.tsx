import type { ReactNode } from "react";
import "./globals.css";

export const metadata = {
  title: "Promise Jar",
  description: "Make a crypto promise to a friend. Your wallet keeps the receipts.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
