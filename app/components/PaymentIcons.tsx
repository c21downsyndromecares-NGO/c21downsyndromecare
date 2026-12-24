// Decorative payment marks. Buttons carry the accessible names, so every SVG is aria-hidden.
const mark = "h-6 w-auto shrink-0";

export function VisaIcon() {
  return <svg className={mark} viewBox="0 0 48 30" aria-hidden="true" focusable="false" data-icon="visa"><rect width="48" height="30" rx="4" fill="#fff" stroke="#cbd5e1" /><text x="24" y="21" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="15" fontWeight="900" fontStyle="italic" fill="#1a1f71">VISA</text></svg>;
}

export function MastercardIcon() {
  return <svg className={mark} viewBox="0 0 48 30" aria-hidden="true" focusable="false" data-icon="mastercard"><rect width="48" height="30" rx="4" fill="#fff" stroke="#cbd5e1" /><circle cx="19" cy="15" r="8" fill="#eb001b" /><circle cx="29" cy="15" r="8" fill="#f79e1b" fillOpacity=".9" /></svg>;
}

export function VerveIcon() {
  return <svg className={mark} viewBox="0 0 48 30" aria-hidden="true" focusable="false" data-icon="verve"><rect width="48" height="30" rx="4" fill="#fff" stroke="#cbd5e1" /><text x="24" y="20" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="12" fontWeight="800" fill="#00425f">Verve</text><rect x="9" y="23" width="30" height="2" rx="1" fill="#ee312a" /></svg>;
}

export function ApplePayIcon() {
  return <svg className={mark} viewBox="0 0 48 30" aria-hidden="true" focusable="false" data-icon="apple-pay"><rect width="48" height="30" rx="4" fill="#000" /><path d="M14.2 9.4c.5-.6.8-1.4.7-2.2-.7 0-1.5.5-2 1.100-.4.500-.8 1.400-.7 2.100.8.100 1.500-.4 2-1zm.700 1.100c-1.100-.1-2.100.6-2.600.6-.6 0-1.400-.6-2.300-.6-1.200 0-2.300.7-2.900 1.800-1.200 2.100-.3 5.300.9 7 .6.800 1.300 1.800 2.200 1.700.9 0 1.200-.6 2.300-.6 1 0 1.300.6 2.300.6.900 0 1.500-.8 2.100-1.700.7-1 .9-1.900.9-2-.0 0-1.800-.7-1.800-2.700 0-1.700 1.400-2.500 1.400-2.600-.8-1.100-2-1.300-2.500-1.500z" fill="#fff" transform="translate(2 -1) scale(.95)" /><text x="28" y="20" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="11" fontWeight="600" fill="#fff">Pay</text></svg>;
}

export function GooglePayIcon() {
  return <svg className={mark} viewBox="0 0 48 30" aria-hidden="true" focusable="false" data-icon="google-pay"><rect width="48" height="30" rx="4" fill="#fff" stroke="#cbd5e1" /><text x="14" y="20" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="14" fontWeight="700"><tspan fill="#4285f4">G</tspan></text><text x="31" y="20" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="11" fontWeight="600" fill="#5f6368">Pay</text></svg>;
}

export function GenericCardIcon() {
  return <svg className={mark} viewBox="0 0 48 30" aria-hidden="true" focusable="false" data-icon="card"><rect width="48" height="30" rx="4" fill="#fff" stroke="#cbd5e1" /><rect y="7" width="48" height="5" fill="#475569" /><rect x="6" y="19" width="14" height="3" rx="1.500" fill="#94a3b8" /></svg>;
}

export function BankIcon() {
  return <svg className={mark} viewBox="0 0 48 30" aria-hidden="true" focusable="false" data-icon="bank"><rect width="48" height="30" rx="4" fill="#fff" stroke="#cbd5e1" /><path d="M24 5 11 11v2h26v-2zM14 15h3v8h-3zm8 0h3v8h-3zm8 0h3v8h-3zM11 24h26v2H11z" fill="#0f4c81" /></svg>;
}
