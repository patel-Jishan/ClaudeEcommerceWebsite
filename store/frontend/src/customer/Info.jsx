import { api } from '../services/api';
import { useTitle } from '../hooks';
import { useShop } from '../context/Shop';
import { useToast } from '../context/Toast';
import { Form } from '../components/ui';

// Starter policy text. It must be reviewed by a lawyer and matched to the real business before launch.
const PAGES = {
  about: ['About us', [['What we are building', 'A multi-category store for shoppers in India, with a calmer way to browse: clear photography, honest prices and straightforward order tracking.'], ['Where we deliver', 'We currently deliver within India only.']]],
  privacy: ['Privacy policy', [['Information we collect', 'Your name, email, mobile number, delivery addresses, order history and the preferences you set.'], ['How we use it', 'To process orders, deliver them, send service messages and, only with your consent, marketing or WhatsApp updates.'], ['Who we share it with', 'Payment, shipping, email, messaging and image hosting providers, only as needed to run the service. Card and UPI details are handled by the payment provider and are not stored by us.'], ['Your choices', 'You can edit your profile and consent settings in your account, and contact us to request access to or deletion of your data.']]],
  terms: ['Terms and conditions', [['Orders', 'An order is accepted once payment is verified or a Cash on Delivery order is confirmed. We may cancel an order affected by a stock or pricing error and will refund any amount paid.'], ['Prices', 'Prices are in Indian rupees. Delivery charges are shown before you place an order.'], ['Accounts', 'Keep your password private. You are responsible for activity on your account.']]],
  returns: ['Return and refund policy', [['Cancellations', 'You can cancel from your account until the order ships.'], ['Returns', 'Contact us within 7 days of delivery about a damaged, defective or incorrect item. Keep the packaging and invoice. Some categories, such as grocery and personal care, may not be returnable once opened.'], ['Refunds', 'Approved refunds for online payments go back to the original method. Cash on Delivery refunds are sent by bank transfer or UPI. Banks may take several working days to credit them.']]],
};
export function InfoPage({ page }) {
  const [title, sections] = PAGES[page];
  useTitle(title);
  return <article className="wrap max-w-4xl pt-14"><h1 className="display text-5xl sm:text-7xl">{title}</h1>{sections.map(([h, t]) => <section key={h} className="mt-10 grid gap-3 border-t border-black/15 pt-6 md:grid-cols-[1fr_2fr]"><h2 className="font-display text-xl font-semibold">{h}</h2><p className="max-w-prose leading-relaxed text-stone">{t}</p></section>)}</article>;
}
export function Contact() {
  useTitle('Contact us');
  const { settings } = useShop(), toast = useToast();
  return <div className="wrap grid gap-12 pt-14 lg:grid-cols-2"><div><h1 className="display text-5xl sm:text-7xl">Contact us</h1><p className="mt-5 max-w-sm text-stone">Questions about an order or a product? Send us a message.</p><address className="mt-8 not-italic">{[settings?.supportEmail, settings?.supportPhone, settings?.address].filter(Boolean).map((x) => <p key={x}>{x}</p>)}</address></div><div className="bg-white p-6"><Form reset fields={[{ name: 'name', label: 'Your name' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'message', label: 'Message', type: 'textarea' }]} submitLabel="Send message" onSubmit={async (body) => toast((await api('/contact', { method: 'POST', body })).message)} /></div></div>;
}
