import './globals.css';
export const metadata = { title: 'Crypto Coin Analyzer', description: 'Live analysis for any coin', manifest: '/manifest.json', appleWebApp: { capable: true, title: 'Coin Analyzer' }, icons: { icon: '/icon-192.png', apple: '/icon-192.png' } };
export const viewport = { themeColor: '#0b0e11', width: 'device-width', initialScale: 1 };
export default function RootLayout({ children }) {
  return (<html lang="en"><body>{children}</body></html>);
}
