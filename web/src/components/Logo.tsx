import { useId } from 'react';

// Logotipas: žalia plytelė su baltu čekiu, kuriame iškirpta raidė E.
// Meniu juostoje kas ~14 s E apatinė juosta susitraukia (E → F, „Flow“), todėl ji piešiama atskirai.


// 1) Čekio kontūras su dantukais viršuje ir apačioje
const receiptOutline =
  'M14 11L17 7L20 11L23 7L26 11L29 7L32 11L35 7L38 11L41 7L44 11L47 7L50 11' + // viršus, iš kairės į dešinę
  'V53L47 57L44 53L41 57L38 53L35 57L32 53L29 57L26 53L23 57L20 53L17 57L14 53Z'; // apačia, iš dešinės į kairę

// 2) Raidės F dalis – skylė čekyje (E = F + apatinė juosta)
const letterF = 'M21 15H42V21H27V24H37V30H27V39H21Z';

// 3) Brūkšninis kodas
const barcode =
  'M21 44h2v7h-2z M24 44h1v7h-1z M26 44h3v7h-3z M31 44h1v7h-1z M33 44h2v7h-2z M37 44h1v7h-1z M39 44h3v7h-3z';

export function Logo({ withText = true }: { withText?: boolean }) {
  // Unikalūs gradientų id – logotipas puslapyje gali būti kelis kartus
  const id = useId();
  const fill = `${id}-fill`;
  return (
    <span className="logo">
      <svg className="logo-mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <defs>
          {/* userSpaceOnUse – E juosta gauna tą pačią spalvą kaip plytelė toje vietoje */}
          <linearGradient id={fill} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="64" y2="64">
            <stop offset="0" stopColor="#3ddc97" />
            <stop offset="0.5" stopColor="#1aae72" />
            <stop offset="1" stopColor="#0b7f56" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill={`url(#${fill})`} />
        {/* evenodd – F ir brūkšninio kodo vietoje skylės */}
        <path className="logo-paper" fillRule="evenodd" d={`${receiptOutline} ${letterF} ${barcode}`} />
        {/* 4) Apatinė E juosta – atskiras stačiakampis, kad būtų galima animuoti */}
        <rect className="logo-e-foot" x="27" y="33" width="15" height="6" fill={`url(#${fill})`} />
      </svg>
      {withText && (
        <span className="logo-text">
          Expense<b>Flow</b>
        </span>
      )}
    </span>
  );
}
