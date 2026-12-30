import type { Metadata, Viewport } from 'next';
import { connection } from 'next/server';
import { Bricolage_Grotesque, Figtree, Cormorant_Garamond } from 'next/font/google';
import MotionProvider from '@/components/MotionProvider';
import DomTranslateGuard from '@/components/DomTranslateGuard';
import { ToastProvider } from '@/components/ui/Toast';
import BackgroundFX from '@/components/fx/BackgroundFX';
import './globals.css';

const fontBody = Figtree({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-body',
  display: 'swap',
});

const fontDisplay = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-display',
  display: 'swap',
});

const fontDiploma = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-diploma',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Empoderadas Diversas | Plataforma de Capacitación',
  icons: { icon: '/logos/empoderadas-diversas.png' },
  description:
    'Plataforma integral de formación, mentoría, clases virtuales y seguimiento de impacto para el empoderamiento y la diversidad.',
  // El traductor automático del navegador reescribe los textos que React administra y rompe la página al primer
  // cambio (pantalla "Algo salió mal"). La plataforma está en español: se pide no traducirla.
  other: { google: 'notranslate' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Ocupa toda la pantalla en celulares con muesca; los márgenes seguros se resuelven en cada componente.
  viewportFit: 'cover',
  themeColor: '#3b0764',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // El nonce de la CSP cambia en cada solicitud: las páginas se generan en el momento, no en la compilación.
  await connection();
  return (
    <html lang="es" translate="no" className={`${fontBody.variable} ${fontDisplay.variable} ${fontDiploma.variable}`}>
      <body className="notranslate bg-grain min-h-dvh font-sans text-slate-800 antialiased selection:bg-fuchsia-500 selection:text-white">
        <a
          href="#contenido"
          className="skip-link rounded-xl bg-purple-600 px-4 py-2 text-sm font-bold text-white shadow-lift"
        >
          Saltar al contenido
        </a>
        <DomTranslateGuard />
        <MotionProvider>
          <ToastProvider>
            <BackgroundFX />
            <div className="relative z-content">{children}</div>
          </ToastProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
