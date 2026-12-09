function getThemeForSlug(slug) {
  const s = slug.toLowerCase();

  if (s.includes('wallet') || s.includes('cardholder')) {
    const isBrown = s.includes('brown');
    const body = isBrown ? '#78350F' : '#1E293B';
    const flap = isBrown ? '#92400E' : '#0F172A';
    const stitch = isBrown ? '#FDE68A' : '#94A3B8';
    return {
      bgA: '#0B1633',
      bgB: '#312E81',
      title: isBrown ? 'Leather Cardholder' : 'Black Leather Wallet',
      art: `
        <rect x="120" y="75" width="180" height="120" rx="14" fill="${body}" stroke="#475569" stroke-width="2"/>
        <rect x="128" y="83" width="164" height="104" rx="10" fill="none" stroke="${stitch}" stroke-dasharray="4 4" stroke-width="1.5" opacity="0.75"/>
        <path d="M210 75 h76 a14 14 0 0 1 14 14 v92 a14 14 0 0 1 -14 14 h-76 z" fill="${flap}" opacity="0.9"/>
        <rect x="242" y="122" width="46" height="26" rx="8" fill="${body}" stroke="${stitch}" stroke-width="1.5"/>
        <circle cx="256" cy="135" r="4" fill="#E2E8F0"/>
        <path d="M126 112 l12 8" stroke="#CBD5E1" stroke-width="2" stroke-linecap="round" opacity="0.7"/>
      `,
    };
  }

  if (s.includes('phone') || s.includes('iphone')) {
    return {
      bgA: '#0F172A',
      bgB: '#4C1D95',
      title: 'Midnight Smartphone',
      art: `
        <rect x="162" y="46" width="96" height="178" rx="18" fill="#090D16" stroke="#64748B" stroke-width="3"/>
        <rect x="170" y="58" width="80" height="154" rx="12" fill="url(#screenGrad)"/>
        <rect x="195" y="63" width="30" height="6" rx="3" fill="#0F172A"/>
        <path d="M170 175 L198 140 L218 162 L232 146 L250 175 V212 H170 Z" fill="#1E3A8A" opacity="0.8"/>
        <circle cx="228" cy="100" r="10" fill="#FDE68A" opacity="0.85"/>
      `,
      extraDefs: `<linearGradient id="screenGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#312E81"/><stop offset="100%" stop-color="#0EA5E9"/></linearGradient>`,
    };
  }

  if (s.includes('key')) {
    return {
      bgA: '#0B1633',
      bgB: '#1E3A8A',
      title: 'Keychain & Keys',
      art: `
        <path d="M140 50 Q210 95 210 112" fill="none" stroke="#1D4ED8" stroke-width="12" stroke-linecap="round"/>
        <circle cx="210" cy="116" r="22" fill="none" stroke="#E2E8F0" stroke-width="6"/>
        <g transform="translate(210,128) rotate(22)">
          <rect x="-5" y="0" width="10" height="72" rx="4" fill="#CBD5E1"/>
          <rect x="5" y="44" width="12" height="7" rx="2" fill="#CBD5E1"/>
          <rect x="5" y="57" width="9" height="7" rx="2" fill="#CBD5E1"/>
        </g>
        <g transform="translate(202,126) rotate(-26)">
          <rect x="-5" y="0" width="10" height="68" rx="4" fill="#F59E0B"/>
          <rect x="-15" y="42" width="10" height="7" rx="2" fill="#F59E0B"/>
          <rect x="-13" y="54" width="8" height="7" rx="2" fill="#F59E0B"/>
        </g>
      `,
    };
  }

  if (s.includes('backpack') || s.includes('tote')) {
    const isTote = s.includes('tote');
    return {
      bgA: '#0F172A',
      bgB: '#4338CA',
      title: isTote ? 'Navy Canvas Tote' : 'Canvas Backpack',
      art: isTote
        ? `
          <path d="M172 95 C172 55 248 55 248 95" fill="none" stroke="#93C5FD" stroke-width="8" stroke-linecap="round"/>
          <path d="M142 95 H278 L266 210 H154 Z" fill="#1E3A8A" stroke="#60A5FA" stroke-width="2"/>
          <rect x="172" y="128" width="76" height="44" rx="6" fill="#172554" opacity="0.8"/>
        `
        : `
          <path d="M182 68 C182 44 238 44 238 68" fill="none" stroke="#94A3B8" stroke-width="8" stroke-linecap="round"/>
          <rect x="148" y="68" width="124" height="145" rx="28" fill="#334155" stroke="#64748B" stroke-width="2.5"/>
          <rect x="166" y="132" width="88" height="62" rx="14" fill="#1E293B" stroke="#475569" stroke-width="2"/>
          <line x1="176" y1="146" x2="244" y2="146" stroke="#CBD5E1" stroke-width="3" stroke-linecap="round"/>
          <circle cx="234" cy="112" r="7" fill="#FACC15"/>
        `,
    };
  }

  if (s.includes('id')) {
    return {
      bgA: '#0B1633',
      bgB: '#5B21B6',
      title: 'Student ID Card',
      art: `
        <rect x="120" y="76" width="180" height="118" rx="14" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="3"/>
        <rect x="120" y="76" width="180" height="28" rx="14" fill="#4F46E5"/>
        <rect x="136" y="116" width="44" height="54" rx="8" fill="#CBD5E1"/>
        <circle cx="158" cy="134" r="10" fill="#64748B"/>
        <path d="M142 162 C142 150 174 150 174 162" fill="#64748B"/>
        <rect x="194" y="120" width="86" height="10" rx="4" fill="#334155"/>
        <rect x="194" y="138" width="66" height="8" rx="4" fill="#94A3B8"/>
        <rect x="194" y="154" width="52" height="8" rx="4" fill="#CBD5E1"/>
      `,
    };
  }

  if (s.includes('earbud')) {
    return {
      bgA: '#0F172A',
      bgB: '#6D28D9',
      title: 'Wireless Earbuds Case',
      art: `
        <rect x="155" y="72" width="110" height="130" rx="34" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="3"/>
        <line x1="157" y1="116" x2="263" y2="116" stroke="#94A3B8" stroke-width="2.5"/>
        <rect x="186" y="111" width="48" height="8" rx="4" fill="#CBD5E1"/>
        <circle cx="210" cy="150" r="5" fill="#10B981"/>
      `,
    };
  }

  if (s.includes('bottle') || s.includes('tumbler')) {
    const isRed = s.includes('red') || s.includes('tumbler');
    const body = isRed ? '#DC2626' : '#0D9488';
    const shade = isRed ? '#991B1B' : '#115E59';
    return {
      bgA: '#0B1633',
      bgB: '#1E293B',
      title: isRed ? 'Red Travel Tumbler' : 'Teal Insulated Bottle',
      art: `
        <rect x="184" y="48" width="52" height="22" rx="6" fill="#1E293B" stroke="#475569" stroke-width="2"/>
        <path d="M172 74 H248 L254 198 A14 14 0 0 1 240 212 H180 A14 14 0 0 1 166 198 Z" fill="${body}" stroke="${shade}" stroke-width="2.5"/>
        <rect x="174" y="96" width="14" height="96" rx="7" fill="#FFFFFF" opacity="0.18"/>
      `,
    };
  }

  if (s.includes('textbook') || s.includes('book')) {
    return {
      bgA: '#0B1633',
      bgB: '#1D4ED8',
      title: 'Hardcover Textbook',
      art: `
        <rect x="138" y="54" width="144" height="168" rx="10" fill="#1E40AF" stroke="#93C5FD" stroke-width="2.5"/>
        <rect x="138" y="54" width="22" height="168" rx="6" fill="#172554"/>
        <rect x="174" y="80" width="90" height="34" rx="6" fill="#DBEAFE"/>
        <rect x="184" y="90" width="70" height="6" rx="3" fill="#1E3A8A"/>
        <rect x="184" y="101" width="48" height="5" rx="2" fill="#3B82F6"/>
        <rect x="282" y="96" width="12" height="22" rx="2" fill="#10B981"/>
      `,
    };
  }

  if (s.includes('laptop')) {
    return {
      bgA: '#0F172A',
      bgB: '#3730A3',
      title: '14-inch Ultrabook',
      art: `
        <rect x="112" y="64" width="196" height="122" rx="10" fill="#CBD5E1" stroke="#94A3B8" stroke-width="2.5"/>
        <rect x="122" y="74" width="176" height="102" rx="4" fill="#1E293B"/>
        <path d="M96 190 H324 L312 206 H108 Z" fill="#94A3B8"/>
        <rect x="186" y="192" width="48" height="5" rx="2" fill="#475569"/>
      `,
    };
  }

  if (s.includes('umbrella')) {
    return {
      bgA: '#0B1633',
      bgB: '#065F46',
      title: 'Forest Green Umbrella',
      art: `
        <path d="M120 132 C132 72 288 72 300 132 Q270 118 240 132 Q210 118 180 132 Q150 118 120 132 Z" fill="#059669" stroke="#6EE7B7" stroke-width="2"/>
        <line x1="210" y1="68" x2="210" y2="195" stroke="#D97706" stroke-width="6" stroke-linecap="round"/>
        <path d="M210 195 C210 215 182 215 182 195" fill="none" stroke="#B45309" stroke-width="7" stroke-linecap="round"/>
      `,
    };
  }

  if (s.includes('watch')) {
    return {
      bgA: '#0F172A',
      bgB: '#312E81',
      title: 'Sport Smartwatch',
      art: `
        <rect x="186" y="42" width="48" height="52" rx="8" fill="#1E293B"/>
        <rect x="186" y="176" width="48" height="52" rx="8" fill="#1E293B"/>
        <rect x="166" y="84" width="88" height="102" rx="22" fill="#090D16" stroke="#64748B" stroke-width="3"/>
        <rect x="176" y="96" width="68" height="78" rx="14" fill="#0F172A"/>
        <text x="210" y="142" text-anchor="middle" fill="#38BDF8" font-family="monospace" font-size="20" font-weight="700">12:45</text>
      `,
    };
  }

  if (s.includes('glasses')) {
    return {
      bgA: '#0B1633',
      bgB: '#78350F',
      title: 'Eyeglasses & Case',
      art: `
        <rect x="115" y="128" width="190" height="72" rx="30" fill="#78350F" stroke="#D97706" stroke-width="2.5"/>
        <circle cx="166" cy="96" r="28" fill="rgba(255,255,255,0.12)" stroke="#F59E0B" stroke-width="5"/>
        <circle cx="254" cy="96" r="28" fill="rgba(255,255,255,0.12)" stroke="#F59E0B" stroke-width="5"/>
        <path d="M194 94 Q210 86 226 94" fill="none" stroke="#F59E0B" stroke-width="5"/>
      `,
    };
  }

  return {
    bgA: '#0B1633',
    bgB: '#6D28D9',
    title: slug.replace(/[-_]/g, ' ').toUpperCase(),
    art: `
      <rect x="145" y="88" width="130" height="74" rx="14" fill="#CBD5E1" stroke="#64748B" stroke-width="2.5"/>
      <rect x="162" y="108" width="26" height="14" rx="3" fill="#1E293B"/>
      <rect x="198" y="108" width="26" height="14" rx="3" fill="#1E293B"/>
      <rect x="234" y="108" width="26" height="14" rx="3" fill="#1E293B"/>
      <path d="M145 125 H108" stroke="#94A3B8" stroke-width="7" stroke-linecap="round"/>
    `,
  };
}

export function renderDemoItemSvg(slug) {
  const theme = getThemeForSlug(slug);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="280" viewBox="0 0 420 280">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${theme.bgA}"/>
      <stop offset="100%" stop-color="${theme.bgB}"/>
    </linearGradient>
    ${theme.extraDefs || ''}
  </defs>
  <rect width="420" height="280" fill="url(#bg)"/>
  <circle cx="360" cy="40" r="85" fill="#8B5CF6" opacity="0.18"/>
  <circle cx="60" cy="240" r="75" fill="#38BDF8" opacity="0.12"/>
  ${theme.art}
  <text x="210" y="256" text-anchor="middle" fill="#E2E8F0" font-family="Inter,Arial,sans-serif" font-size="13" font-weight="600">${theme.title}</text>
</svg>`;
}
