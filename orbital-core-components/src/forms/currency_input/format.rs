//! Locale and currency tables, display formatting and input normalisation for
//! [`CurrencyInput`](super::CurrencyInput). Everything here is pure text work on canonical
//! decimal strings (`"-1234.56"`), so amounts never pass through a float.

/// Which side of the number the currency symbol sits on.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SymbolSide {
    /// `$1,234.56`
    Prefix,
    /// `1.234,56 €`
    Suffix,
}

/// How digits are grouped in the whole part.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Grouping {
    /// `1,234,567`
    Thousands,
    /// `12,34,567`: the first group is three digits, the rest are pairs.
    Lakh,
}

/// Number format of one locale.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LocaleFormat {
    /// Separator between digit groups.
    pub group: char,
    /// Decimal mark.
    pub decimal: char,
    /// Side the currency symbol sits on.
    pub side: SymbolSide,
    /// Digit grouping style.
    pub grouping: Grouping,
}

const EN_US: LocaleFormat = LocaleFormat {
    group: ',',
    decimal: '.',
    side: SymbolSide::Prefix,
    grouping: Grouping::Thousands,
};

impl LocaleFormat {
    /// Format for a BCP 47 tag such as `de-DE`. Matches the full tag first, then the
    /// language; an unknown locale falls back to `en-US`.
    pub fn for_tag(tag: &str) -> Self {
        let tag = tag.replace('_', "-");
        let lower = tag.to_ascii_lowercase();
        let language = lower.split('-').next().unwrap_or("");
        match lower.as_str() {
            "de-ch" | "fr-ch" | "it-ch" => Self {
                group: '’',
                ..EN_US
            },
            "en-in" | "hi-in" => Self {
                grouping: Grouping::Lakh,
                ..EN_US
            },
            "pt-br" => Self {
                group: '.',
                decimal: ',',
                ..EN_US
            },
            _ => match language {
                "de" | "es" | "it" | "nl" | "pt" | "tr" | "id" | "da" => Self {
                    group: '.',
                    decimal: ',',
                    side: SymbolSide::Suffix,
                    grouping: Grouping::Thousands,
                },
                "fr" | "ru" | "pl" | "cs" | "sv" | "nb" | "no" | "fi" | "uk" => Self {
                    group: '\u{202f}',
                    decimal: ',',
                    side: SymbolSide::Suffix,
                    grouping: Grouping::Thousands,
                },
                _ => EN_US,
            },
        }
    }
}

/// Symbol and minor-unit digits of a currency.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CurrencyFormat {
    /// ISO 4217 code, upper case.
    pub code: String,
    /// Text shown beside the number; the code itself for currencies without a known sign.
    pub symbol: String,
    /// Decimal places the currency allows.
    pub digits: usize,
}

impl CurrencyFormat {
    /// Format for an ISO 4217 code. Unknown codes use the code as the symbol and two decimals.
    pub fn for_code(code: &str) -> Self {
        let code = code.trim().to_ascii_uppercase();
        let (symbol, digits) = match code.as_str() {
            "USD" => ("$", 2),
            "EUR" => ("€", 2),
            "GBP" => ("£", 2),
            "JPY" => ("¥", 0),
            "INR" => ("₹", 2),
            "BRL" => ("R$", 2),
            "CHF" => ("CHF", 2),
            "KRW" => ("₩", 0),
            "CAD" => ("CA$", 2),
            "AUD" => ("A$", 2),
            _ => (code.as_str(), 2),
        };
        Self {
            symbol: symbol.to_string(),
            digits,
            code,
        }
    }
}

/// Why [`normalize_input`] refused an edit.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Reject {
    /// A character that is not a digit, group separator, decimal mark or sign.
    Characters,
    /// More decimal places than the currency allows (the number allowed).
    Decimals(usize),
    /// A minus sign while negatives are off.
    Negative,
    /// A group separator after the decimal mark, or a second decimal mark: text written
    /// for a different locale.
    Ambiguous,
}

/// An edit that was accepted.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Parsed {
    /// Canonical decimal string: `-?digits(.digits)?`, or empty for no amount yet.
    pub canonical: String,
    /// The edit as the field shows it while focused: the locale's decimal mark, no group
    /// separators, and a trailing mark or lone minus kept so typing can continue.
    pub display: String,
}

fn is_space(c: char) -> bool {
    c.is_whitespace() || matches!(c, '\u{00a0}' | '\u{202f}' | '\u{2009}')
}

/// Clean typed or pasted text and check it against the locale and currency.
///
/// Drops spaces, the currency symbol and its ISO code, and the locale's group separators,
/// so `USD 1,234.5` and `1.234,5 €` both read as an amount. Refuses what it can't read.
pub fn normalize_input(
    raw: &str,
    locale: LocaleFormat,
    currency: &CurrencyFormat,
    allow_negative: bool,
) -> Result<Parsed, Reject> {
    let mut text = raw.trim().to_string();
    // Longest first, so "R$" goes before "$". Case-insensitive for the ISO code.
    let upper = text.to_ascii_uppercase();
    if let Some(at) = upper.find(&currency.code) {
        text.replace_range(at..at + currency.code.len(), "");
    }
    for symbol in [currency.symbol.as_str(), "$", "€", "£", "¥", "₹"] {
        text = text.replace(symbol, "");
    }
    let mut chars: Vec<char> = text.chars().filter(|c| !is_space(*c)).collect();

    let negative = matches!(chars.first(), Some('-' | '−'));
    if negative {
        if !allow_negative {
            return Err(Reject::Negative);
        }
        chars.remove(0);
    }

    let mut whole = String::new();
    let mut frac = String::new();
    let mut seen_decimal = false;
    for c in chars {
        if c.is_ascii_digit() {
            if seen_decimal {
                frac.push(c);
            } else {
                whole.push(c);
            }
        } else if c == locale.decimal {
            if seen_decimal {
                return Err(Reject::Ambiguous);
            }
            seen_decimal = true;
        } else if c == locale.group || (locale.group == '’' && c == '\'') {
            if seen_decimal {
                return Err(Reject::Ambiguous);
            }
        } else {
            return Err(Reject::Characters);
        }
    }
    // A currency with no minor unit refuses the decimal mark itself, so "1235." never shows.
    if frac.len() > currency.digits || (seen_decimal && currency.digits == 0) {
        return Err(Reject::Decimals(currency.digits));
    }

    let sign = if negative { "-" } else { "" };
    let mut display = format!("{sign}{whole}");
    if seen_decimal {
        display.push(locale.decimal);
        display.push_str(&frac);
    }
    let canonical = if whole.is_empty() && frac.is_empty() {
        String::new()
    } else {
        let int = whole.trim_start_matches('0');
        let int = if int.is_empty() { "0" } else { int };
        if frac.is_empty() {
            format!("{sign}{int}")
        } else {
            format!("{sign}{int}.{frac}")
        }
    };
    Ok(Parsed { canonical, display })
}

/// Round a canonical decimal string to `digits` places, half away from zero.
pub fn round_to(canonical: &str, digits: usize) -> String {
    let (sign, body) = match canonical.strip_prefix('-') {
        Some(rest) => ("-", rest),
        None => ("", canonical),
    };
    let (int, frac) = body.split_once('.').unwrap_or((body, ""));
    if frac.len() <= digits {
        return canonical.to_string();
    }
    let round_up = frac.as_bytes()[digits] >= b'5';
    let mut kept: Vec<u8> = int.bytes().chain(frac.bytes().take(digits)).collect();
    if round_up {
        let mut i = kept.len();
        loop {
            if i == 0 {
                kept.insert(0, b'1');
                break;
            }
            i -= 1;
            if kept[i] == b'9' {
                kept[i] = b'0';
            } else {
                kept[i] += 1;
                break;
            }
        }
    }
    let int_len = kept.len() - digits;
    let int = String::from_utf8_lossy(&kept[..int_len]).into_owned();
    let frac = String::from_utf8_lossy(&kept[int_len..]).into_owned();
    // A rounded-to-zero negative reads as plain zero.
    let all_zero = int.bytes().chain(frac.bytes()).all(|b| b == b'0');
    let sign = if all_zero { "" } else { sign };
    if digits == 0 {
        format!("{sign}{int}")
    } else {
        format!("{sign}{int}.{frac}")
    }
}

fn group_digits(int: &str, locale: LocaleFormat) -> String {
    let n = int.len();
    let mut out = String::new();
    for (i, c) in int.chars().enumerate() {
        let from_end = n - i;
        if i > 0 {
            let boundary = match locale.grouping {
                Grouping::Thousands => from_end % 3 == 0,
                Grouping::Lakh => from_end == 3 || (from_end > 3 && (from_end - 3) % 2 == 0),
            };
            if boundary {
                out.push(locale.group);
            }
        }
        out.push(c);
    }
    out
}

/// The amount as the field shows it while focused: the canonical text with the locale's
/// decimal mark and no group separators.
pub fn plain_text(canonical: &str, locale: LocaleFormat) -> String {
    canonical.replace('.', &locale.decimal.to_string())
}

/// The amount as the field shows it at rest: grouped, padded to the currency's decimals,
/// without the symbol (the field draws that beside the text).
pub fn format_amount(canonical: &str, locale: LocaleFormat, currency: &CurrencyFormat) -> String {
    if canonical.is_empty() || canonical == "-" {
        return String::new();
    }
    let rounded = round_to(canonical, currency.digits);
    let (sign, body) = match rounded.strip_prefix('-') {
        Some(rest) => ("-", rest),
        None => ("", rounded.as_str()),
    };
    let (int, frac) = body.split_once('.').unwrap_or((body, ""));
    let mut out = format!("{sign}{}", group_digits(int, locale));
    if currency.digits > 0 {
        out.push(locale.decimal);
        out.push_str(frac);
        for _ in frac.len()..currency.digits {
            out.push('0');
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn loc(tag: &str) -> LocaleFormat {
        LocaleFormat::for_tag(tag)
    }
    fn cur(code: &str) -> CurrencyFormat {
        CurrencyFormat::for_code(code)
    }
    fn parse(raw: &str, tag: &str, code: &str) -> Result<String, Reject> {
        normalize_input(raw, loc(tag), &cur(code), false).map(|p| p.canonical)
    }

    #[test]
    fn formats_per_locale() {
        assert_eq!(
            format_amount("1234.56", loc("en-US"), &cur("USD")),
            "1,234.56"
        );
        assert_eq!(
            format_amount("1234.56", loc("de-DE"), &cur("EUR")),
            "1.234,56"
        );
        assert_eq!(
            format_amount("1234.56", loc("fr-FR"), &cur("EUR")),
            "1\u{202f}234,56"
        );
        assert_eq!(
            format_amount("1234.56", loc("de-CH"), &cur("CHF")),
            "1’234.56"
        );
        assert_eq!(
            format_amount("1234.56", loc("pt-BR"), &cur("BRL")),
            "1.234,56"
        );
        assert_eq!(format_amount("1234.56", loc("ja-JP"), &cur("JPY")), "1,235");
        assert_eq!(
            format_amount("1234567", loc("en-IN"), &cur("INR")),
            "12,34,567.00"
        );
        assert_eq!(
            format_amount("1234.5", loc("en-US"), &cur("USD")),
            "1,234.50"
        );
        assert_eq!(format_amount("-45", loc("en-US"), &cur("USD")), "-45.00");
        assert_eq!(format_amount("", loc("en-US"), &cur("USD")), "");
    }

    #[test]
    fn symbol_side_follows_the_locale() {
        assert_eq!(loc("en-US").side, SymbolSide::Prefix);
        assert_eq!(loc("de-DE").side, SymbolSide::Suffix);
        assert_eq!(loc("fr-FR").side, SymbolSide::Suffix);
        assert_eq!(loc("ja-JP").side, SymbolSide::Prefix);
        assert_eq!(loc("xx-YY").side, SymbolSide::Prefix);
    }

    #[test]
    fn rounds_half_away_from_zero() {
        assert_eq!(round_to("1234.56", 0), "1235");
        assert_eq!(round_to("0.995", 2), "1.00");
        assert_eq!(round_to("-0.4", 0), "0");
        assert_eq!(round_to("-2.5", 0), "-3");
        assert_eq!(round_to("12.3", 2), "12.3");
    }

    #[test]
    fn typed_and_pasted_text_is_cleaned() {
        assert_eq!(parse("1,234.5", "en-US", "USD").as_deref(), Ok("1234.5"));
        assert_eq!(
            parse("USD 1,234.5", "en-US", "USD").as_deref(),
            Ok("1234.5")
        );
        assert_eq!(parse("$1,234.50", "en-US", "USD").as_deref(), Ok("1234.50"));
        assert_eq!(
            parse("1.234,5\u{a0}€", "de-DE", "EUR").as_deref(),
            Ok("1234.5")
        );
        assert_eq!(parse(" £2000 ", "en-GB", "GBP").as_deref(), Ok("2000"));
        assert_eq!(parse("1’234.56", "de-CH", "CHF").as_deref(), Ok("1234.56"));
        assert_eq!(parse("007", "en-US", "USD").as_deref(), Ok("7"));
    }

    #[test]
    fn partial_edits_keep_typing_possible() {
        let p = normalize_input("12.", loc("en-US"), &cur("USD"), false).unwrap();
        assert_eq!((p.canonical.as_str(), p.display.as_str()), ("12", "12."));
        let p = normalize_input("-", loc("en-US"), &cur("USD"), true).unwrap();
        assert_eq!((p.canonical.as_str(), p.display.as_str()), ("", "-"));
        let p = normalize_input("", loc("en-US"), &cur("USD"), false).unwrap();
        assert_eq!(p.canonical, "");
        assert_eq!(parse(".5", "en-US", "USD").as_deref(), Ok("0.5"));
    }

    #[test]
    fn refuses_what_it_cannot_read() {
        assert_eq!(parse("12.345", "en-US", "USD"), Err(Reject::Decimals(2)));
        assert_eq!(parse("1235.5", "ja-JP", "JPY"), Err(Reject::Decimals(0)));
        assert_eq!(parse("1235.", "ja-JP", "JPY"), Err(Reject::Decimals(0)));
        assert_eq!(parse("120a", "en-US", "USD"), Err(Reject::Characters));
        assert_eq!(parse("-45", "en-US", "USD"), Err(Reject::Negative));
        // en-US text pasted into a de-DE field reads as two decimal marks.
        assert_eq!(parse("1,234.56", "de-DE", "EUR"), Err(Reject::Ambiguous));
        assert_eq!(parse("1.234,56", "en-US", "USD"), Err(Reject::Ambiguous));
        assert_eq!(parse("1.2.3", "en-US", "USD"), Err(Reject::Ambiguous));
    }

    #[test]
    fn negatives_pass_when_allowed() {
        let p = normalize_input("-45.5", loc("en-US"), &cur("USD"), true).unwrap();
        assert_eq!(p.canonical, "-45.5");
    }
}
