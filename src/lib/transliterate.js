// Lightweight Devanagari (Hindi), Bengali & Odia -> Romanized Hinglish/Banglish/Odiya-English transliterator
// Zero dependencies; preserves English text, numbers, and punctuation as-is.

export const DICTATION_LANGS = [
  { id: 'en-IN', label: 'EN', fullLabel: 'English (India)', speechLang: 'en-IN', romanize: false },
  { id: 'hi-roman', label: 'HI→Eng', fullLabel: 'Hindi in English (Hinglish)', speechLang: 'hi-IN', romanize: true },
  { id: 'bn-roman', label: 'BN→Eng', fullLabel: 'Bengali in English (Banglish)', speechLang: 'bn-IN', romanize: true },
  { id: 'or-roman', label: 'OD→Eng', fullLabel: 'Odia in English (Odia-Roman)', speechLang: 'or-IN', romanize: true },
  { id: 'hi-native', label: 'हिन्दी', fullLabel: 'Hindi (Devanagari)', speechLang: 'hi-IN', romanize: false },
  { id: 'bn-native', label: 'বাংলা', fullLabel: 'Bengali (Bangla)', speechLang: 'bn-IN', romanize: false },
  { id: 'or-native', label: 'ଓଡ଼ିଆ', fullLabel: 'Odia (ଓଡ଼ିଆ)', speechLang: 'or-IN', romanize: false },
];

const DEVANAGARI_VOWELS = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo', ऋ: 'ri',
  ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऑ: 'o',
};

const DEVANAGARI_MATRAS = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e',
};

const DEVANAGARI_CONSONANTS = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'ng',
  च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'ny',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm',
  य: 'y', र: 'r', ल: 'l', व: 'v',
  श: 'sh', ष: 'sh', स: 's', ह: 'h',
  ळ: 'l',
  // Precomposed nukta forms
  क़: 'q', ख़: 'kh', ग़: 'gh', ज़: 'z', ड़: 'r', ढ़: 'rh', फ़: 'f', य़: 'y',
};

const DEVANAGARI_NUKTA_BASE = {
  क: 'q', ख: 'kh', ग: 'gh', ज: 'z', ड: 'r', ढ: 'rh', फ: 'f', य: 'y',
};

const BENGALI_VOWELS = {
  অ: 'o', আ: 'a', ই: 'i', ঈ: 'ee', উ: 'u', ঊ: 'oo', ঋ: 'ri',
  এ: 'e', ঐ: 'oi', ও: 'o', ঔ: 'ou',
};

const BENGALI_MATRAS = {
  'া': 'a', 'ি': 'i', 'ী': 'ee', 'ু': 'u', 'ূ': 'oo', 'ৃ': 'ri',
  'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৌ': 'ou',
};

const BENGALI_CONSONANTS = {
  ক: 'k', খ: 'kh', গ: 'g', ঘ: 'gh', ঙ: 'ng',
  চ: 'ch', ছ: 'chh', জ: 'j', ঝ: 'jh', ঞ: 'ny',
  ট: 't', ঠ: 'th', ড: 'd', ঢ: 'dh', ণ: 'n',
  ত: 't', থ: 'th', দ: 'd', ধ: 'dh', ন: 'n',
  প: 'p', ফ: 'ph', ব: 'b', ভ: 'bh', ম: 'm',
  য: 'j', র: 'r', ল: 'l',
  শ: 'sh', ষ: 'sh', স: 's', হ: 'h',
  য়: 'y', ড়: 'r', ঢ়: 'rh', ৎ: 't',
};

const BENGALI_NUKTA_BASE = {
  য: 'y', ড: 'r', ঢ: 'rh',
};

const ODIA_VOWELS = {
  ଅ: 'a', ଆ: 'aa', ଇ: 'i', ଈ: 'ee', ଉ: 'u', ଊ: 'oo', ଋ: 'ri',
  ଏ: 'e', ଐ: 'ai', ଓ: 'o', ଔ: 'au',
};

const ODIA_MATRAS = {
  'ା': 'aa', 'ି': 'i', 'ୀ': 'ee', 'ୁ': 'u', 'ূ': 'oo', 'ୃ': 'ri',
  'େ': 'e', 'ୈ': 'ai', 'ୋ': 'o', 'ୌ': 'au',
};

const ODIA_CONSONANTS = {
  କ: 'k', ଖ: 'kh', ଗ: 'g', ଘ: 'gh', ଙ: 'ng',
  ଚ: 'ch', ଛ: 'chh', ଜ: 'j', ଝ: 'jh', ଞ: 'ny',
  ଟ: 't', ଠ: 'th', ଡ: 'd', ଢ: 'dh', ଣ: 'n',
  ତ: 't', ଥ: 'th', ଦ: 'd', ଧ: 'dh', ନ: 'n',
  ପ: 'p', ଫ: 'ph', ବ: 'b', ଭ: 'bh', ମ: 'm',
  ଯ: 'j', ୟ: 'y', ର: 'r', ଲ: 'l', ଳ: 'l', ୱ: 'w',
  ଶ: 'sh', ଷ: 'sh', ସ: 's', ହ: 'h',
  ଡ଼: 'r', ঢ়: 'rh',
};

const ODIA_NUKTA_BASE = {
  ଡ: 'r', ঢ: 'rh',
};

const INDIC_DIGITS = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
  '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
  '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
  '୦': '0', '୧': '1', '୨': '2', '୩': '3', '୪': '4',
  '୫': '5', '୬': '6', '୭': '7', '୮': '8', '୯': '9',
};

function isDevanagariChar(ch) {
  const code = ch.charCodeAt(0);
  return code >= 0x0900 && code <= 0x097f;
}

function isBengaliChar(ch) {
  const code = ch.charCodeAt(0);
  return code >= 0x0980 && code <= 0x09ff;
}

function isOdiaChar(ch) {
  const code = ch.charCodeAt(0);
  return code >= 0x0b00 && code <= 0x0b7f;
}

function transliterateWord(word) {
  let out = '';
  const chars = Array.from(word);

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];

    if (INDIC_DIGITS[ch]) {
      out += INDIC_DIGITS[ch];
      continue;
    }

    // Devanagari handling
    if (isDevanagariChar(ch)) {
      if (DEVANAGARI_VOWELS[ch]) {
        out += DEVANAGARI_VOWELS[ch];
        continue;
      }
      if (ch === 'ं' || ch === 'ँ') {
        out += 'n';
        continue;
      }
      if (ch === 'ः') {
        out += 'h';
        continue;
      }
      if (ch === '्' || ch === '़') continue;

      if (DEVANAGARI_CONSONANTS[ch]) {
        let cons = DEVANAGARI_CONSONANTS[ch];
        let cursor = i + 1;
        if (chars[cursor] === '़') {
          cons = DEVANAGARI_NUKTA_BASE[ch] || cons;
          cursor += 1;
        }
        const after = chars[cursor];
        if (after === '्') {
          // Halant suppresses inherent vowel
          out += cons;
          i = cursor;
        } else if (after && DEVANAGARI_MATRAS[after]) {
          out += cons + DEVANAGARI_MATRAS[after];
          i = cursor;
        } else {
          // Inherent 'a' (drop trailing schwa at end of multi-letter words for natural Hinglish)
          const isWordEnd = cursor >= chars.length;
          out += isWordEnd && out.length > 0 ? cons : `${cons}a`;
          i = cursor - 1;
        }
        continue;
      }
      if (DEVANAGARI_MATRAS[ch]) {
        out += DEVANAGARI_MATRAS[ch];
        continue;
      }
      out += ch;
      continue;
    }

    // Bengali handling
    if (isBengaliChar(ch)) {
      if (BENGALI_VOWELS[ch]) {
        out += BENGALI_VOWELS[ch];
        continue;
      }
      if (ch === 'ং') {
        out += 'ng';
        continue;
      }
      if (ch === 'ঁ') {
        out += 'n';
        continue;
      }
      if (ch === 'ঃ') {
        out += 'h';
        continue;
      }
      if (ch === '্' || ch === '়') continue;

      if (BENGALI_CONSONANTS[ch]) {
        let cons = BENGALI_CONSONANTS[ch];
        let cursor = i + 1;
        if (chars[cursor] === '়') {
          cons = BENGALI_NUKTA_BASE[ch] || cons;
          cursor += 1;
        }
        const after = chars[cursor];
        if (after === '্') {
          out += cons;
          i = cursor;
        } else if (after && BENGALI_MATRAS[after]) {
          out += cons + BENGALI_MATRAS[after];
          i = cursor;
        } else if (ch === 'ৎ') {
          out += 't';
          i = cursor - 1;
        } else {
          const isWordEnd = cursor >= chars.length;
          const inherent = out.length === 0 ? 'o' : 'a';
          out += isWordEnd && out.length > 0 ? cons : `${cons}${inherent}`;
          i = cursor - 1;
        }
        continue;
      }
      if (BENGALI_MATRAS[ch]) {
        out += BENGALI_MATRAS[ch];
        continue;
      }
      if (next === '্' && ch === 'য়') {
        out += 'y';
        continue;
      }
      out += ch;
      continue;
    }

    // Odia handling
    if (isOdiaChar(ch)) {
      if (ODIA_VOWELS[ch]) {
        out += ODIA_VOWELS[ch];
        continue;
      }
      if (ch === 'ଂ') {
        out += 'ng';
        continue;
      }
      if (ch === 'ଁ') {
        out += 'n';
        continue;
      }
      if (ch === 'ଃ') {
        out += 'h';
        continue;
      }
      if (ch === '୍' || ch === '଼') continue;

      if (ODIA_CONSONANTS[ch]) {
        let cons = ODIA_CONSONANTS[ch];
        let cursor = i + 1;
        if (chars[cursor] === '଼') {
          cons = ODIA_NUKTA_BASE[ch] || cons;
          cursor += 1;
        }
        const after = chars[cursor];
        if (after === '୍') {
          out += cons;
          i = cursor;
        } else if (after && ODIA_MATRAS[after]) {
          out += cons + ODIA_MATRAS[after];
          i = cursor;
        } else {
          const isWordEnd = cursor >= chars.length;
          const inherent = out.length === 0 ? 'a' : 'a';
          out += isWordEnd && out.length > 0 ? cons : `${cons}${inherent}`;
          i = cursor - 1;
        }
        continue;
      }
      if (ODIA_MATRAS[ch]) {
        out += ODIA_MATRAS[ch];
        continue;
      }
      out += ch;
      continue;
    }

    out += ch;
  }

  return out;
}

export function transliterateToRoman(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .split(/(\s+)/)
    .map((token) => (/^\s+$/.test(token) ? token : transliterateWord(token)))
    .join('');
}
