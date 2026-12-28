use leptos::prelude::*;

#[derive(Clone, Copy, Default, PartialEq, Eq)]
pub enum SpinnerSize {
    ExtraTiny,
    Tiny,
    ExtraSmall,
    Small,
    #[default]
    Medium,
    Large,
    ExtraLarge,
    Huge,
}

impl SpinnerSize {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::ExtraTiny => "extra-tiny",
            Self::Tiny => "tiny",
            Self::ExtraSmall => "extra-small",
            Self::Small => "small",
            Self::Medium => "medium",
            Self::Large => "large",
            Self::ExtraLarge => "extra-large",
            Self::Huge => "huge",
        }
    }
}

#[component]
pub fn BaseSpinner(
    #[prop(optional, into)] class: MaybeProp<String>,
    #[prop(optional, into)] label: MaybeProp<String>,
    #[prop(optional, into)] size: Signal<SpinnerSize>,
    #[prop(optional)] children: Option<Children>,
) -> impl IntoView {
    // A random id differs between the server render and hydration, and hydration keeps
    // the server's static `id`. Pick it on the client; the label `id` and
    // `aria-labelledby` both read this signal, so they always agree.
    let id = RwSignal::new(None::<String>);
    Effect::new(move |_| {
        id.set(Some(format!(
            "orbital-spinner-label-{}",
            crate::new_field_id()
        )));
    });
    let spinner_label = label;
    let children_flag = children.is_some();
    let labelledby = move || {
        spinner_label.with(|label| {
            if label.is_some() || children_flag {
                id.get()
            } else {
                None
            }
        })
    };

    view! {
        <div
            class=move || {
                let mut parts = vec![
                    "orbital-spinner".to_string(),
                    format!("orbital-spinner--{}", size.get().as_str()),
                ];
                if let Some(extra) = class.get() {
                    if !extra.is_empty() {
                        parts.push(extra);
                    }
                }
                parts.join(" ")
            }
            role="progressbar"
            aria-labelledby=labelledby
        >
            <span class="orbital-spinner__spinner" aria-hidden="true">
                <span class="orbital-spinner__spinner-tail"></span>
            </span>
            {label.get().map(|text| view! {
                <span class="orbital-spinner__label" id=move || id.get()>{text}</span>
            })}
            {children.map(|children| view! {
                <span class="orbital-spinner__label" id=move || id.get()>{children()}</span>
            })}
        </div>
    }
}
