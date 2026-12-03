import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Город говорит спасибо",
  description: "Городские задания и награды для жителей Казани.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ru"><body>{children}</body></html>;
}
