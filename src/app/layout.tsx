import type { Metadata, Viewport } from 'next';
import { connection } from 'next/server';
import localFont from 'next/font/local';
import MotionProvider from '@/components/MotionProvider';
import { ToastProvider } from '@/components/ui/Toast';
import BackgroundFX from '@/components/fx/BackgroundFX';
import './globals.css';

// Fuentes alojadas en el proyecto (src/app/fonts, subconjunto latin, que cubre el español): la compilación no
// depende de Google Fonts, que a veces responde mal y rompía el despliegue en `next/font`.
const fontBody = localFont({
  src: [{ path: './fonts/figtree-latin-normal.woff2', weight: '400 700', style: 'normal' }],
  variable: '--font-body',
  display: 'swap',
});

const fontDisplay = localFont({
  src: [{ path: './fonts/bricolage-latin-normal.woff2', weight: '500 800', style: 'normal' }],
  variable: '--font-display',
  display: 'swap',
});

const fontDiploma = localFont({
  src: [
    { path: './fonts/cormorant-latin-normal.woff2', weight: '500 700', style: 'normal' },
    { path: './fonts/cormorant-latin-italic.woff2', weight: '500 700', style: 'italic' },
  ],
  variable: '--font-diploma',
  display: 'swap',
  adjustFontFallback: 'Times New Roman',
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
