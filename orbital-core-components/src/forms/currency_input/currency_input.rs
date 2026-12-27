use super::format::{
    format_amount, normalize_input, plain_text, round_to, CurrencyFormat, LocaleFormat, Reject,
    SymbolSide,
};
use crate::{
    Body1, Input, InputAppearance, InputEvents, InputPrefix, InputSize, InputSuffix, Select,
    SelectAppearance,
};
use leptos::{ev, prelude::*};
use orbital_base_components::Handler;
use orbital_macros::component_doc;
use orbital_style::inject_style;

const CURRENCY_INPUT_CSS: &str = include_str!("currency_input.css");

/// Why an edit was undone, in the words the notice under the field uses.
fn reject_message(
    reason: Reject,
    locale: LocaleFormat,
    currency: &CurrencyFormat,
    kept: &str,
) -> String {
    let why = match reason {
        Reject::Characters => format!("Only digits and {} are allowed.", locale.decimal),
        Reject::Decimals(0) => format!("{} has no decimal places.", currency.code),
        Reject::Decimals(n) => format!("Up to {n} decimal places."),
        Reject::Negative => "This amount can't be negative.".to_string(),
        Reject::Ambiguous => format!("Use {} for decimals.", locale.decimal),
    };
    if kept.is_empty() {
        why
    } else {
        format!("{why} Kept {kept}.")
    }
}

/// CurrencyInput is an amount field for money: it puts the currency symbol on the side the
/// locale uses, groups digits and places the decimal mark the locale's way, and cleans up
/// typed or pasted text.
///
/// The amount lives in a canonical decimal string (`"1234.56"`, `"-45"`, or `""` when empty),
/// so nothing passes through a float. The field shows the plain number while it has focus,
/// with the locale's decimal mark and no group separators, so the caret never jumps over a
/// separator. On blur it shows the grouped, padded form (`1.234,50`). An edit that can't be
/// read is undone and the last good text stays, with a short notice under the field saying why.
///
/// # When to use
///
/// - Prices, balances, fees and other amounts in one currency, in any locale
/// - Forms where the user picks the currency too: pass `currencies` to show a Select beside
///   the amount
/// - Use [`Input`](crate::Input) for free text and [`NumericStepper`](crate::NumericStepper)
///   for counts and quantities, where a symbol and decimals don't matter
///
/// # Usage
///
/// 1. Create a `RwSignal<String>` for the amount and pass it as `value`. It holds the canonical
///    decimal string, so parse it where you need a number.
/// 2. Set `currency` (an ISO 4217 code signal, default `USD`) and `locale` (a BCP 47 tag such as
///    `de-DE`, default `en-US`). Supported locales cover en, de, fr, pt-BR, ja, en-IN and de-CH
///    separators; an unknown tag falls back to `en-US`.
/// 3. Pass `currencies` to show a currency Select. Choosing a code redraws the symbol and
///    decimals and rounds the amount when the new currency has fewer decimals (JPY has none).
/// 4. Set `allow_negative` for refunds and corrections. Without it a leading minus is refused.
/// 5. Wrap it in [`Field`](crate::Field) for a label.
///
/// The amount is one native text input, so it has one tab stop (the Select adds a second).
/// The notice under it is a polite live region, so a screen reader hears why an edit was
/// undone. The symbol is text beside the input, not a color or icon.
///
/// # Best Practices
///
/// ## Do's
///
/// * Keep the amount as the canonical string and format only for display
/// * Give the field a visible label through `Field`
/// * Offer `currencies` only when the user can really choose
///
/// ## Don'ts
///
/// * Don't store the formatted text; it changes with the locale
/// * Don't parse the value into an `f64` for money math
///
/// # Examples
///
/// ## Basic
/// en-US, USD: the symbol comes first, commas group, the dot is the decimal mark.
/// <!-- preview -->
/// ```rust,ignore
/// use crate::{CurrencyInput, Field};
/// let price = RwSignal::new("1234.56".to_string());
/// view! {
///     <div data-testid="currency-input-basic">
///         <Field label="Price">
///             <CurrencyInput value=price />
///         </Field>
///         <p>"Value: " <span data-testid="currency-input-basic-value">{move || price.get()}</span></p>
///     </div>
/// }
/// ```
///
/// ## Locales
/// The same amount in four locales: separators and symbol side follow the locale.
/// <!-- preview -->
/// ```rust,ignore
/// use crate::{CurrencyInput, Field, Flex, FlexGap};
/// let de = RwSignal::new("1234.56".to_string());
/// let fr = RwSignal::new("1234.56".to_string());
/// let ch = RwSignal::new("1234.56".to_string());
/// let inr = RwSignal::new("1234567".to_string());
/// view! {
///     <div data-testid="currency-input-locales">
///         <Flex vertical=true gap=FlexGap::Medium>
///             <div data-testid="currency-input-de">
///                 <Field label="Betrag (de-DE)">
///                     <CurrencyInput value=de currency=RwSignal::new("EUR".to_string()) locale="de-DE" />
///                 </Field>
///             </div>
///             <div data-testid="currency-input-fr">
///                 <Field label="Montant (fr-FR)">
///                     <CurrencyInput value=fr currency=RwSignal::new("EUR".to_string()) locale="fr-FR" />
///                 </Field>
///             </div>
///             <div data-testid="currency-input-ch">
///                 <Field label="Betrag (de-CH)">
///                     <CurrencyInput value=ch currency=RwSignal::new("CHF".to_string()) locale="de-CH" />
///                 </Field>
///             </div>
///             <div data-testid="currency-input-in">
///                 <Field label="Amount (en-IN)">
///                     <CurrencyInput value=inr currency=RwSignal::new("INR".to_string()) locale="en-IN" />
///                 </Field>
///             </div>
///         </Flex>
///     </div>
/// }
/// ```
///
/// ## Multi-currency
/// Pass `currencies` to show a Select. Switching to JPY rounds the amount, because yen has no
/// decimals.
/// <!-- preview -->
/// ```rust,ignore
/// use crate::{CurrencyInput, Field};
/// let amount = RwSignal::new("1234.56".to_string());
/// let currency = RwSignal::new("USD".to_string());
/// view! {
///     <div data-testid="currency-input-multi">
///         <Field label="Amount">
///             <CurrencyInput
///                 value=amount
///                 currency=currency
///                 locale="en-GB"
///                 currencies=vec!["USD".to_string(), "EUR".to_string(), "GBP".to_string(), "JPY".to_string()]
///             />
///         </Field>
///         <p>"Value: " <span data-testid="currency-input-multi-value">{move || amount.get()}</span></p>
///     </div>
/// }
/// ```
///
/// ## Negative amounts
/// With `allow_negative` the field accepts a leading minus, for refunds and corrections.
/// <!-- preview -->
/// ```rust,ignore
/// use crate::{CurrencyInput, Field};
/// let adjustment = RwSignal::new("-45".to_string());
/// view! {
///     <div data-testid="currency-input-negative">
///         <Field label="Adjustment">
///             <CurrencyInput value=adjustment allow_negative=true />
///         </Field>
///     </div>
/// }
/// ```
///
/// ## Rejected edits
/// Type `12.345` and the third decimal is undone, with the notice saying why.
/// <!-- preview -->
/// ```rust,ignore
/// use crate::{CurrencyInput, Field};
/// let price = RwSignal::new("12.34".to_string());
/// view! {
///     <div data-testid="currency-input-reject">
///         <Field label="Price">
///             <CurrencyInput value=price />
///         </Field>
///     </div>
/// }
/// ```
///
/// ## Disabled
/// A disabled input keeps its formatted amount and ignores edits.
/// <!-- preview -->
/// ```rust,ignore
/// use crate::{CurrencyInput, Field};
/// let deposit = RwSignal::new("250".to_string());
/// view! {
///     <div data-testid="currency-input-disabled">
///         <Field label="Deposit">
///             <CurrencyInput value=deposit disabled=true currency=RwSignal::new("GBP".to_string()) locale="en-GB" />
///         </Field>
///     </div>
/// }
/// ```
#[component_doc(
    category = "Inputs",
    preview_slug = "currency-input",
    preview_label = "CurrencyInput",
    preview_icon = icondata::AiDollarOutlined,
)]
#[component]
pub fn CurrencyInput(
    /// The amount as a canonical decimal string (`"1234.56"`, `"-45"`), or empty when there is
    /// no amount. Two-way: the field writes each accepted edit here, and a change from outside
    /// is formatted into the field when it doesn't have focus.
    value: RwSignal<String>,
    /// ISO 4217 code of the currency, such as `USD` or `JPY`. It sets the symbol and how many
    /// decimals the field accepts. Default `USD`. With `currencies` set, the Select writes the
    /// chosen code here.
    #[prop(optional)]
    currency: Option<RwSignal<String>>,
    /// BCP 47 locale tag, such as `de-DE`. It sets the group separator, decimal mark and which
    /// side the symbol sits on. Default `en-US`; an unknown tag falls back to `en-US`.
    #[prop(optional, into)]
    locale: MaybeProp<String>,
    /// ISO codes to offer in a Select beside the amount. Unset shows no Select.
    #[prop(optional, into)]
    currencies: Option<Vec<String>>,
    /// When true, a leading minus is accepted. Default false: a minus is refused.
    #[prop(optional, into)]
    allow_negative: Signal<bool>,
    /// Text shown while the field is empty. Default is zero in the locale's format (`0.00`).
    #[prop(optional, into)]
    placeholder: MaybeProp<String>,
    /// Orbital visual size of the input and the Select (small, medium, large). Default medium.
    #[prop(optional, into)]
    size: Signal<InputSize>,
    /// When true, the amount and the Select can't be changed. Default false.
    #[prop(optional, into)]
    disabled: Signal<bool>,
    /// Extra CSS class names merged onto the root element.
    #[prop(optional, into)]
    class: MaybeProp<String>,
) -> impl IntoView {
    inject_style("orbital-currency-input", CURRENCY_INPUT_CSS);

    let currency = currency.unwrap_or_else(|| RwSignal::new("USD".to_string()));
    let locale_format = Memo::new(move |_| {
        LocaleFormat::for_tag(&locale.get().unwrap_or_else(|| "en-US".to_string()))
    });
    let currency_format = Memo::new(move |_| CurrencyFormat::for_code(&currency.get()));
    let side = Memo::new(move |_| locale_format.get().side);

    let focused = RwSignal::new(false);
    let notice = RwSignal::new(None::<String>);
    // The text in the input. At rest it's the formatted amount; while focused it's the edit.
    let text = RwSignal::new(format_amount(
        &value.get_untracked(),
        locale_format.get_untracked(),
        &currency_format.get_untracked(),
    ));
    let last_good = StoredValue::new(String::new());
    // Set when an undone edit puts the last good text back, so the effect run that
    // text change causes keeps the notice instead of clearing it.
    let restoring = StoredValue::new(false);

    // A change from outside, or a new locale or currency: round to the currency's decimals,
    // then show the amount at rest. While focused, the field's own edits drive `value`.
    Effect::new(move |_| {
        let v = value.get();
        let locale = locale_format.get();
        let currency = currency_format.get();
        let rounded = round_to(&v, currency.digits);
        if rounded != v {
            notice.set(Some(match currency.digits {
                0 => format!("{} has no decimal places. Rounded.", currency.code),
                n => format!("Rounded to {n} decimal places."),
            }));
            value.set(rounded);
            return;
        }
        if !focused.get_untracked() {
            text.set(format_amount(&v, locale, &currency));
        }
    });

    // Each edit while focused: clean it, or undo it and keep the last good text.
    Effect::new(move |_| {
        let raw = text.get();
        if !focused.get_untracked() {
            return;
        }
        let locale = locale_format.get_untracked();
        let currency = currency_format.get_untracked();
        match normalize_input(&raw, locale, &currency, allow_negative.get_untracked()) {
            Ok(parsed) => {
                if restoring.get_value() {
                    restoring.set_value(false);
                } else {
                    notice.set(None);
                }
                last_good.set_value(parsed.display.clone());
                if parsed.display != raw {
                    text.set(parsed.display);
                }
                if value.get_untracked() != parsed.canonical {
                    value.set(parsed.canonical);
                }
            }
            Err(reason) => {
                let kept = last_good.get_value();
                notice.set(Some(reject_message(reason, locale, &currency, &kept)));
                if kept != raw {
                    restoring.set_value(true);
                    text.set(kept);
                }
            }
        }
    });

    let on_focus = Handler::on(move |_event: ev::FocusEvent| {
        focused.set(true);
        notice.set(None);
        let plain = plain_text(&value.get_untracked(), locale_format.get_untracked());
        last_good.set_value(plain.clone());
        text.set(plain);
        // Swapping the grouped text for the plain number resets the caret, so select
        // the whole amount once the new text is in the input: the next keystroke or
        // paste replaces it, as it would in a field that was just tabbed into.
        #[cfg(target_arch = "wasm32")]
        if let Some(input) = _event
            .target()
            .and_then(|t| wasm_bindgen::JsCast::dyn_into::<web_sys::HtmlInputElement>(t).ok())
        {
            leptos::task::spawn_local_scoped(async move {
                leptos::task::tick().await;
                input.select();
            });
        }
    });
    let on_blur = Handler::on(move |_: ev::FocusEvent| {
        focused.set(false);
        notice.set(None);
        let locale = locale_format.get_untracked();
        let currency = currency_format.get_untracked();
        if let Ok(parsed) = normalize_input(
            &text.get_untracked(),
            locale,
            &currency,
            allow_negative.get_untracked(),
        ) {
            if value.get_untracked() != parsed.canonical {
                value.set(parsed.canonical);
            }
        }
        text.set(format_amount(&value.get_untracked(), locale, &currency));
    });

    let placeholder = move || {
        placeholder
            .get()
            .unwrap_or_else(|| format_amount("0", locale_format.get(), &currency_format.get()))
    };
    let symbol = move || {
        view! {
            <Body1 class="orbital-currency-input__symbol">
                <span data-testid="currency-input-symbol">{move || currency_format.get().symbol}</span>
            </Body1>
        }
    };

    let amount = move || {
        let appearance = InputAppearance {
            placeholder: MaybeProp::derive(move || Some(placeholder())),
            disabled,
            size,
            input_style: MaybeProp::from("text-align: inherit".to_string()),
            autocomplete: MaybeProp::from("off".to_string()),
            ..Default::default()
        };
        let events = InputEvents {
            on_focus: Some(on_focus.clone()),
            on_blur: Some(on_blur.clone()),
            ..Default::default()
        };
        match side.get() {
            SymbolSide::Prefix => view! {
                <Input bind=text appearance=appearance events=events>
                    <InputPrefix slot>{symbol()}</InputPrefix>
                </Input>
            }
            .into_any(),
            SymbolSide::Suffix => view! {
                <Input bind=text appearance=appearance events=events>
                    <InputSuffix slot>{symbol()}</InputSuffix>
                </Input>
            }
            .into_any(),
        }
    };

    let select = currencies.map(|codes| {
        let size = Signal::derive(move || match size.get() {
            InputSize::Small => crate::SelectSize::Small,
            InputSize::Medium => crate::SelectSize::Medium,
            InputSize::Large => crate::SelectSize::Large,
        });
        view! {
            <div data-testid="currency-input-select">
                <Select
                    bind=currency
                    appearance=SelectAppearance { disabled, size, ..Default::default() }
                    aria_label="Currency"
                >
                    {codes
                        .into_iter()
                        .map(|code| {
                            let label = code.clone();
                            view! { <option value=code>{label}</option> }
                        })
                        .collect_view()}
                </Select>
            </div>
        }
    });

    view! {
        <div class=move || {
            let extra = class.get().unwrap_or_default();
            format!("orbital-currency-input {extra}")
        }>
            <div class="orbital-currency-input__row" data-testid="currency-input">
                {amount}
                {select}
            </div>
            <div
                class="orbital-currency-input__notice"
                role="status"
                aria-live="polite"
                data-testid="currency-input-notice"
            >
                {move || notice.get()}
            </div>
        </div>
    }
}
