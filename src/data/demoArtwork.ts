import type { ItemCategory, ItemColor } from '@/domain/constants';

const COLOR_HEX: Record<ItemColor, { fill: string; accent: string }> = {
  Black: { fill: '#1E293B', accent: '#64748B' },
  Navy: { fill: '#0F1E36', accent: '#3B82F6' },
  Silver: { fill: '#94A3B8', accent: '#E2E8F0' },
  White: { fill: '#E2E8F0', accent: '#94A3B8' },
  Emerald: { fill: '#065F46', accent: '#10B981' },
  Red: { fill: '#991B1B', accent: '#F87171' },
  Brown: { fill: '#78350F', accent: '#D97706' },
  Gold: { fill: '#B45309', accent: '#FBBF24' },
  Blue: { fill: '#1D4ED8', accent: '#60A5FA' },
  Multicolor: { fill: '#0F766E', accent: '#F59E0B' },
};

function categoryGlyph(category: ItemCategory, fill: string, accent: string): string {
  switch (category) {
    case 'Electronics':
      return `<rect x="74" y="48" width="92" height="64" rx="12" fill="${fill}" stroke="${accent}" stroke-width="3"/><circle cx="120" cy="80" r="14" fill="none" stroke="${accent}" stroke-width="3"/><path d="M90 124H150" stroke="${accent}" stroke-width="4" stroke-linecap="round"/>`;
    case 'ID & Cards':
      return `<rect x="64" y="54" width="112" height="68" rx="10" fill="${fill}" stroke="${accent}" stroke-width="3"/><circle cx="92" cy="84" r="12" fill="${accent}"/><rect x="114" y="74" width="46" height="7" rx="3" fill="${accent}"/><rect x="114" y="88" width="34" height="6" rx="3" fill="#CBD5E1"/>`;
    case 'Books & Notes':
      return `<path d="M74 46H158C163 46 167 50 167 55V126C167 131 163 135 158 135H74V46Z" fill="${fill}" stroke="${accent}" stroke-width="3"/><line x1="90" y1="46" x2="90" y2="135" stroke="${accent}" stroke-width="3"/><rect x="104" y="68" width="44" height="8" rx="3" fill="${accent}"/>`;
    case 'Keys & Access':
      return `<circle cx="96" cy="84" r="20" fill="none" stroke="${accent}" stroke-width="5"/><path d="M116 84H168M148 84V98M162 84V94" stroke="${accent}" stroke-width="5" stroke-linecap="round"/>`;
    case 'Bags & Wallets':
      return `<rect x="72" y="58" width="96" height="74" rx="14" fill="${fill}" stroke="${accent}" stroke-width="3"/><path d="M96 58V48C96 42 101 38 107 38H133C139 38 144 42 144 48V58" fill="none" stroke="${accent}" stroke-width="4"/><path d="M72 86H168" stroke="${accent}" stroke-width="3"/>`;
    case 'Accessories & Eyewear':
      return `<rect x="64" y="70" width="46" height="32" rx="10" fill="${fill}" stroke="${accent}" stroke-width="3.5"/><rect x="130" y="70" width="46" height="32" rx="10" fill="${fill}" stroke="${accent}" stroke-width="3.5"/><path d="M110 82C116 78 124 78 130 82" stroke="${accent}" stroke-width="3.5"/>`;
    case 'Bottles & Gear':
      return `<rect x="98" y="48" width="44" height="86" rx="12" fill="${fill}" stroke="${accent}" stroke-width="3"/><rect x="108" y="36" width="24" height="12" rx="4" fill="${accent}"/><path d="M98 84H142" stroke="${accent}" stroke-width="2.5"/>`;
    default:
      return `<circle cx="120" cy="86" r="34" fill="${fill}" stroke="${accent}" stroke-width="3"/><path d="M108 86L117 95L135 76" stroke="${accent}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
}

export function createItemSvgDataUrl(category: ItemCategory, color: ItemColor, label: string): string {
  const palette = COLOR_HEX[color] ?? COLOR_HEX.Navy;
  const safeLabel = label.replace(/[<>&"']/g, '').slice(0, 26);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" fill="none">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="240" y2="160" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#F7F4EE"/>
        <stop offset="100%" stop-color="#EAE4D7"/>
      </linearGradient>
    </defs>
    <rect width="240" height="160" rx="14" fill="url(#bg)"/>
    <circle cx="204" cy="28" r="36" fill="#0F1E36" fill-opacity="0.05"/>
    ${categoryGlyph(category, palette.fill, palette.accent)}
    <text x="120" y="150" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="#334155">${safeLabel}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
