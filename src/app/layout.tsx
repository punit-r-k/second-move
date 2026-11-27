import type { Metadata } from "next";
import "@lichess-org/chessground/assets/chessground.base.css";
import "./globals.css";
export const metadata: Metadata = {
  title: "Second Move | Personal chess analysis",
  description:
    "Find repeated mistakes in your completed chess games and practice the positions where they happened.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
