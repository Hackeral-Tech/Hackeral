import type { Metadata, Viewport } from "next";
import { Familjen_Grotesk, IBM_Plex_Mono } from "next/font/google";
import "./kit/system.css";
import "./kit/cards.css";
import "./kit/motion.css";
import "./kit/backgrounds.css";
import "./kit/layout.css";
import "./kit/icon.css";
import "./kit/pinned.css";
import "./page.css";
import "./tailwind.css";
import KitBoot from "./KitBoot";
import CustomCursor from "./components/CustomCursor";

const display = Familjen_Grotesk({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-familjen",
  preload: true,
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  variable: "--font-plex-mono",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://hackeral.tech"),
  title: "Hackeral: Every hackathon in Nigeria",
  description:
    "Find open hackathons across Nigeria, join a team and send one submission link judges can open. Every state and the FCT.",
  applicationName: "Hackeral",
  openGraph: {
    type: "website",
    title: "Hackeral: Every hackathon in Nigeria",
    description:
      "Open hackathons, teams and one submission page judges can open. All 36 states and the FCT, on one calendar.",
    images: [{ url: "/og.jpg", width: 1200, height: 630, alt: "Hackeral: Every hackathon in Nigeria" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Hackeral: Every hackathon in Nigeria",
    description: "Open hackathons, teams and one submission page judges can open.",
    images: ["/og.jpg"],
  },
  icons: {
    icon: [{ url: "/hackeral-logo.png", type: "image/png" }],
    apple: [{ url: "/hackeral-logo.png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0f0f0f",
};

const enter = `document.documentElement.classList.add('m-enter');setTimeout(function(){document.documentElement.classList.add('m-enter-done')},700)`;
const moments = `document.documentElement.classList.add('mo-js');setTimeout(function(){document.documentElement.classList.add('mo-safe')},2500)`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-type="software"
      data-radius="soft"
      data-buttons="solid"
      data-motion
      className={`${display.variable} ${mono.variable}`}
    >
      <body>
        <script dangerouslySetInnerHTML={{ __html: enter }} />
        <script dangerouslySetInnerHTML={{ __html: moments }} />
        {children}
        <CustomCursor />
        <KitBoot />
      </body>
    </html>
  );
}

