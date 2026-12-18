export const COUNTRY_CODES = [
  { value: "+1", label: "🇺🇸 +1" },
  { value: "+91", label: "🇮🇳 +91" },
  { value: "+61", label: "🇦🇺 +61" },
  { value: "+44", label: "🇬🇧 +44" },
  { value: "+86", label: "🇨🇳 +86" },
];

// Sort longest first so e.g. "+91" matches before any shorter prefix
const SORTED_CODES = [...COUNTRY_CODES].sort(
  (a, b) => b.value.length - a.value.length
);

/**
 * Split a raw phone string into { countryCode, digits (max 10) }.
 * Falls back to `fallbackCode` (default "+1") when no prefix is present.
 */
export const splitPhoneAndCode = (rawValue, fallbackCode = "+1") => {
  const raw = String(rawValue || "").trim();
  const validFallback = COUNTRY_CODES.some((c) => c.value === fallbackCode)
    ? fallbackCode
    : "+1";

  if (!raw) {
    return { countryCode: validFallback, digits: "" };
  }

  for (const { value } of SORTED_CODES) {
    if (raw.startsWith(value)) {
      const rest = raw.slice(value.length).replace(/\D/g, "").slice(0, 10);
      return { countryCode: value, digits: rest };
    }
  }

  const allDigits = raw.replace(/\D/g, "");
  return {
    countryCode: validFallback,
    digits: allDigits.slice(-10),
  };
};

/**
 * Format up to 10 national digits as "(XXX)XXX-XXXX".
 */
export const formatNationalPhone = (digits) => {
  const clean = String(digits || "").replace(/\D/g, "").slice(0, 10);
  if (!clean) return "";
  if (clean.length <= 3) return `(${clean}`;
  if (clean.length <= 6) return `(${clean.slice(0, 3)})${clean.slice(3)}`;
  return `(${clean.slice(0, 3)})${clean.slice(3, 6)}-${clean.slice(6)}`;
};
