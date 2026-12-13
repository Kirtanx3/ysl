import type { Metadata } from "next";
import "./globals.css";
import ClickGlitch from "./click-glitch";

export const metadata: Metadata = {
  title: "YSL AI",
  description: "Cloud AI powered by Google AI Studio & Kaggle GPU",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col"><ClickGlitch/>{children}</body>
    </html>
  );
}
