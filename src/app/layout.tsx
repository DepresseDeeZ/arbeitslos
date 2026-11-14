import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Arbeitslos — Find work that feels like yours",
  description:
    "Thoughtful job discovery for life and work in Germany. Explore current opportunities, save roles and keep your applications organised.",
  applicationName: "Arbeitslos",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="light">
      <body>{children}</body>
    </html>
  );
}
