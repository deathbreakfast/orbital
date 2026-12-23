use leptos::{html, prelude::*};
use orbital_base_components::new_field_id;
use orbital_macros::component_doc;
use orbital_style::inject_style;
use send_wrapper::SendWrapper;
use wasm_bindgen::{closure::Closure, JsCast};

use crate::Icon;

const EXPANDABLE_CONTENT_CSS: &str = include_str!("expandable_content.css");

/// Body1 line height in px, used when the computed `line-height` can't be read.
const FALLBACK_LINE_HEIGHT_PX: f64 = 20.0;

/// A block of content cut off after a few lines, with a "See more" toggle under it that
/// expands it in place.
///
/// The body is clamped to `lines` lines of Body1 line height and fades out into the surface
/// behind it. The toggle shows "See more" with a chevron; once expanded it shows "See less" and
/// the chevron turns over. The height animates between the two over the medium motion duration
/// with ease-decelerate, and doesn't animate under `prefers-reduced-motion`. When the content
/// already fits within `lines`, there is no toggle and no fade.
///
/// The server can't know whether content overflows, so it renders the body clamped and the
/// toggle in place but hidden. After mount the component measures the content (and keeps
/// measuring it with a `ResizeObserver`): long content then shows the toggle without moving
/// anything, and content that fits drops the clamp and the toggle, shrinking by one toggle row.
/// That way the common case, content long enough to need the toggle, never shifts the layout.
///
/// # When to use
///
/// - Previews of long text in lists and cards: a policy's body, a task description, a comment
/// - Any block where the first few lines are enough to decide whether to read the rest
/// - Use [`Accordion`](crate::Accordion) instead when the hidden part has its own heading, and a
///   link to a detail page when the full text needs its own screen
///
/// # Usage
///
/// 1. Put the content in `children`: a [`MarkdownView`](crate::MarkdownView), [`Body1`](crate::Body1) text, or any block.
/// 2. Set `lines` to how many lines show while collapsed (default 3).
/// 3. Leave `expanded` unset for local state. In a list rendered from a resource, pass a
///    signal the list owns (for example derived from a set of expanded ids kept outside the
///    resource key) so a refetch keeps each row's state.
/// 4. Override `more_label` and `less_label` when the copy needs a noun ("Show full policy").
///
/// The toggle is a `<button type="button">` with `aria-expanded` and `aria-controls` naming the
/// body, so it is one tab stop and Enter or Space toggles it. Focus stays on the toggle after
/// each toggle, and its label changes between the two texts, so the state never depends on the
/// chevron alone. Expanding is local: it never navigates, refetches or remounts what's around it.
///
/// # Best Practices
///
/// ## Do's
///
/// * Keep `lines` the same for every row of one list, so collapsed rows line up
/// * Keep expanded ids out of the list's resource key when you control `expanded`
/// * Put the component on the surface whose color the fade should blend into
///
/// ## Don'ts
///
/// * Don't nest an `ExpandableContent` inside another one
/// * Don't put the only copy of an action (a button or form) below the cut; people may never expand
/// * Don't use it for one-line text; use [`Text`](crate::Text) with `truncate`
///
/// # Examples
///
/// ## Markdown body
/// A policy body in a [`MarkdownView`](crate::MarkdownView), cut after three lines. "See more" expands it in place and "See less" collapses it again.
/// <!-- default -->
/// <!-- preview -->
/// ```rust
/// use crate::MarkdownView;
/// view! {
///     <div data-testid="expandable-content-preview" style="max-width: 420px">
///         <ExpandableContent testid="expandable-content-preview-content">
///             <MarkdownView markdown="**Guests** can view shared projects and comment on tasks. They can't create projects, invite people or change settings.\n\nGuest access ends after 14 days unless an owner extends it. Owners can revoke access at any time from the members page.\n\n- Guests see only the projects shared with them\n- Exports exclude guest comments\n- Removing a guest keeps their comments, attributed to a former member" />
///         </ExpandableContent>
///     </div>
/// }
/// ```
///
/// ## Content that fits
/// Two short sentences fit within three lines, so there is no toggle and no fade.
/// <!-- preview -->
/// ```rust
/// use crate::Body1;
/// view! {
///     <div data-testid="expandable-content-fits" style="max-width: 420px">
///         <ExpandableContent testid="expandable-content-fits-content">
///             <Body1>"Members can invite guests. Owners approve each invite."</Body1>
///         </ExpandableContent>
///     </div>
/// }
/// ```
///
/// ## Controlled, with custom labels
/// The parent owns the `expanded` signal, so a list can keep it outside its resource keys. The button beside the component reads and writes the same signal, and `lines` is set to 2.
/// <!-- preview -->
/// ```rust
/// use crate::{Body1, Button, Caption1};
/// let expanded = RwSignal::new(false);
/// view! {
///     <div data-testid="expandable-content-controlled" style="max-width: 420px">
///         <ExpandableContent
///             expanded=expanded
///             lines=2
///             more_label="Show full policy"
///             less_label="Hide full policy"
///             testid="expandable-content-controlled-content"
///         >
///             <Body1>"Logs are kept for 30 days. Exports are deleted after 7 days unless a legal hold applies to the workspace that owns them. Owners can download an export again while it exists. Deleted exports can't be recovered, and support can't restore them."</Body1>
///         </ExpandableContent>
///         <Button on_click=Callback::new(move |_| expanded.update(|open| *open = !*open))>"Toggle from outside"</Button>
///         <Caption1>
///             <span data-testid="expandable-content-controlled-state">
///                 {move || if expanded.get() { "Expanded" } else { "Collapsed" }}
///             </span>
///         </Caption1>
///     </div>
/// }
/// ```
#[component_doc(
    category = "Data Display",
    preview_slug = "expandable-content",
    preview_label = "Expandable Content",
    preview_icon = icondata::AiColumnHeightOutlined,
)]
#[component]
pub fn ExpandableContent(
    /// Lines shown while collapsed, in Body1 line heights (20px at the default theme).
    /// Defaults to 3; 0 is treated as 1.
    #[prop(default = 3)]
    lines: usize,
    /// Expanded state owned by the parent. Leave unset to keep the state inside the component
    /// (starts collapsed). Pass it when the state must survive the component being rebuilt, as
    /// in a list rendered from a resource, or when something else opens it.
    #[prop(optional)]
    expanded: Option<RwSignal<bool>>,
    /// Toggle text while collapsed. Defaults to "See more".
    #[prop(optional, into)]
    more_label: MaybeProp<String>,
    /// Toggle text while expanded. Defaults to "See less".
    #[prop(optional, into)]
    less_label: MaybeProp<String>,
    /// Extra CSS class names merged onto the root element.
    #[prop(optional, into)]
    class: MaybeProp<String>,
    /// `data-testid` on the root element. The body gets `{testid}-body` and the toggle
    /// `{testid}-toggle`.
    #[prop(optional, into)]
    testid: MaybeProp<String>,
    /// The content to clamp: a [`MarkdownView`](crate::MarkdownView), text, or any block.
    children: Children,
) -> impl IntoView {
    inject_style("orbital-expandable-content", EXPANDABLE_CONTENT_CSS);

    let lines = lines.max(1);
    let expanded = expanded.unwrap_or_else(|| RwSignal::new(false));
    // `None` until measured after mount; the server and the first client render agree on it.
    let overflowing = RwSignal::new(None::<bool>);
    let full_height = RwSignal::new(None::<f64>);
    // The server's id survives hydration on both the body and the toggle, so they agree.
    let body_id = format!("orbital-expandable-content-{}", new_field_id());

    let body_ref = NodeRef::<html::Div>::new();
    let content_ref = NodeRef::<html::Div>::new();
    let tracking = StoredValue::new(None::<Tracking>);

    let measure = move || {
        let (Some(body), Some(content)) = (body_ref.get_untracked(), content_ref.get_untracked())
        else {
            return;
        };
        let full = content.get_bounding_client_rect().height();
        let next = overflows(full, line_height_px(&body), lines);
        if overflowing.try_get_untracked() != Some(Some(next)) {
            overflowing.try_set(Some(next));
        }
        if full_height.try_get_untracked() != Some(Some(full)) {
            full_height.try_set(Some(full));
        }
    };

    let stop = move || {
        if let Some(t) = tracking.try_update_value(Option::take).flatten() {
            t.0.disconnect();
        }
    };

    // Effects only run in the browser, so the server renders the unmeasured state.
    Effect::new(move |_| {
        let Some(content) = content_ref.get() else {
            return;
        };
        stop();
        // Fires once on observe, then whenever the content's box changes size (new text,
        // a loaded image, a narrower container).
        let on_resize = Closure::<dyn FnMut()>::new(measure);
        if let Ok(observer) = web_sys::ResizeObserver::new(on_resize.as_ref().unchecked_ref()) {
            observer.observe(&content);
            tracking.set_value(Some(SendWrapper::new((observer, on_resize))));
        }
        measure();
    });
    on_cleanup(stop);

    let root_class = move || {
        let state = if expanded.get() {
            "expanded"
        } else {
            "collapsed"
        };
        let mut class_name =
            format!("orbital-expandable-content orbital-expandable-content--{state}");
        if let Some(extra) = class.get().filter(|extra| !extra.is_empty()) {
            class_name.push(' ');
            class_name.push_str(&extra);
        }
        class_name
    };
    let body_class = move || {
        if !expanded.get() && overflowing.get() != Some(false) {
            "orbital-expandable-content__body orbital-expandable-content__body--clamped"
        } else {
            "orbital-expandable-content__body"
        }
    };
    let body_style = move || {
        let mut style = format!("--orb-expandable-lines: {lines};");
        if let Some(full) = full_height.get() {
            style.push_str(&format!(" --orb-expandable-full: {full}px;"));
        }
        style
    };
    let toggle_class = move || {
        if overflowing.get().is_none() {
            "orbital-expandable-content__toggle orbital-expandable-content__toggle--pending"
        } else {
            "orbital-expandable-content__toggle"
        }
    };
    let part_testid = move |part: &str| testid.get().map(|id| format!("{id}-{part}"));
    let more = move || more_label.get().unwrap_or_else(|| "See more".to_string());
    let less = move || less_label.get().unwrap_or_else(|| "See less".to_string());
    let controls = body_id.clone();

    view! {
        <div class=root_class data-testid=move || testid.get()>
            <div
                id=body_id
                class=body_class
                style=body_style
                data-testid=move || part_testid("body")
                node_ref=body_ref
            >
                <div class="orbital-expandable-content__content" node_ref=content_ref>
                    {children()}
                </div>
            </div>
            <Show when=move || overflowing.get() != Some(false)>
                <button
                    type="button"
                    class=toggle_class
                    aria-expanded=move || if expanded.get() { "true" } else { "false" }
                    aria-controls=controls.clone()
                    data-testid=move || part_testid("toggle")
                    on:click=move |_| expanded.update(|open| *open = !*open)
                >
                    <span class="orbital-expandable-content__label orbital-expandable-content__label--more">
                        {more}
                    </span>
                    <span class="orbital-expandable-content__label orbital-expandable-content__label--less">
                        {less}
                    </span>
                    <span class="orbital-expandable-content__chevron" aria-hidden="true">
                        <Icon icon=icondata::AiDownOutlined />
                    </span>
                </button>
            </Show>
        </div>
    }
}

/// The ResizeObserver and the callback it holds, kept until cleanup disconnects it.
type Tracking = SendWrapper<(web_sys::ResizeObserver, Closure<dyn FnMut()>)>;

/// Whether content `full` px tall is taller than `lines` lines of `line_height` px.
/// Allows 1px for subpixel rounding.
fn overflows(full: f64, line_height: f64, lines: usize) -> bool {
    full > line_height * lines as f64 + 1.0
}

/// The body's computed `line-height` in px.
fn line_height_px(body: &web_sys::Element) -> f64 {
    window()
        .get_computed_style(body)
        .ok()
        .flatten()
        .and_then(|style| style.get_property_value("line-height").ok())
        .and_then(|value| parse_px(&value))
        .unwrap_or(FALLBACK_LINE_HEIGHT_PX)
}

/// Parses a computed length such as `20px`. `normal` and other keywords give `None`.
fn parse_px(value: &str) -> Option<f64> {
    value
        .trim()
        .strip_suffix("px")?
        .trim()
        .parse::<f64>()
        .ok()
        .filter(|px| *px > 0.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_px_reads_computed_lengths() {
        assert_eq!(parse_px("20px"), Some(20.0));
        assert_eq!(parse_px(" 22.5px "), Some(22.5));
        assert_eq!(parse_px("normal"), None);
        assert_eq!(parse_px("1.4"), None);
        assert_eq!(parse_px("0px"), None);
    }

    #[test]
    fn overflows_compares_against_the_clamp() {
        // Three 20px lines clamp at 60px.
        assert!(!overflows(40.0, 20.0, 3));
        assert!(!overflows(60.0, 20.0, 3));
        assert!(!overflows(60.8, 20.0, 3));
        assert!(overflows(80.0, 20.0, 3));
        assert!(overflows(41.5, 20.0, 2));
    }
}
