import { config } from './config';

const texts = {
  en: { description: 'Split a bill: everyone taps what they had.', newBon: 'New receipt' },
  nl: { description: 'Splits een rekening: iedereen tikt aan wat hij had.', newBon: 'Nieuwe bon' },
}[config.language];
const png = (name: string, size: number, purpose = 'any') => ({
  src: `/${name}.png`,
  sizes: `${size}x${size}`,
  type: 'image/png',
  purpose,
});

/** What a phone needs to install Bon. iPhones take the picture from apple-touch-icon instead. */
export const manifest = {
  id: '/',
  name: 'Bon',
  short_name: 'Bon',
  description: texts.description,
  lang: config.language,
  start_url: '/',
  scope: '/',
  display: 'standalone',
  background_color: '#6e1f35',
  theme_color: '#6e1f35',
  icons: [
    png('icon-192', 192),
    png('icon-512', 512),
    png('icon-maskable', 512, 'maskable'),
    png('icon-mono', 512, 'monochrome'),
  ],
  shortcuts: [{ name: texts.newBon, url: '/new', icons: [png('icon-192', 192)] }],
};
