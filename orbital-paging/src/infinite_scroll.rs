//! Client-side infinite scroll hook for [`Page<T>`](crate::Page) pagination.
//!
//! Provides [`use_paged_infinite_scroll`], a reusable Leptos hook that
//! encapsulates the 4-signal + `use_infinite_scroll` callback pattern
//! established by the notification bell and leaderboard components.
//!
//! This module is only available when the **`leptos`** feature is enabled.

use crate::Page;
use crate::PageRequest;
use leptos::html::Div;
use leptos::prelude::*;
use serde::{de::DeserializeOwned, Serialize};
use std::future::Future;

/// Reactive state returned by [`use_paged_infinite_scroll`].
///
/// All fields are public `RwSignal`s that can be passed directly to child
/// components as props.
pub struct UsePagedInfiniteScroll<T: Send + Sync + 'static> {
    /// Accumulated items across all loaded pages.
    pub items: RwSignal<Vec<T>>,
    /// Whether more pages are available beyond what has been loaded.
    pub has_more: RwSignal<bool>,
    /// Whether a page fetch is currently in flight.
    pub loading: RwSignal<bool>,
    /// Whether the initial load has completed at least once.
    pub ever_loaded: RwSignal<bool>,
    /// Total item count, populated from the first page's
    /// [`total_count`](crate::Page::total_count) field.
    pub total_count: RwSignal<Option<u64>>,
    /// Offset value the hook will pass as the next request's `offset`.
    ///
    /// Updated after each successful page using [`Page::next_request_offset`] when present,
    /// otherwise `prior_offset + returned_items.len()`.
    pub next_request_offset: RwSignal<u32>,
    /// Cursor the hook will pass as the next request's
    /// [`cursor`](crate::PageRequest::cursor): the last page's
    /// [`Page::next_cursor`], or `None` to page by offset only.
    pub next_cursor: RwSignal<Option<String>>,
    /// Text of the last failed page fetch, cleared when a fetch succeeds or on [`reset`](Self::reset).
    ///
    /// A failed first page leaves `items` empty with `ever_loaded` true. A failed
    /// load-more keeps the rows already loaded and stops further load-more until [`retry`](Self::retry).
    pub error: RwSignal<Option<String>>,
    /// Bump to fetch the failed page again; see [`error`](Self::error).
    pub retry: RwSignal<u32>,
    /// The scroll sentinel element reference passed to the hook.
    pub scroll_el: NodeRef<Div>,
}

/// The text shown for a failed page fetch.
///
/// A server function's own message comes back without the framework's
/// "error running server function:" prefix. Other failures keep their full text.
pub fn server_fn_error_message(err: &ServerFnError) -> String {
    match err {
        ServerFnError::ServerError(message) => message.clone(),
        other => other.to_string(),
    }
}

impl<T: Send + Sync + 'static> UsePagedInfiniteScroll<T> {
    /// Clear accumulated items and reset pagination state.
    ///
    /// After calling `reset()`, the infinite-scroll hook will typically
    /// re-fire because the container will be empty (below the distance
    /// threshold), triggering a fresh first-page load.  If your use case
    /// requires an immediate guaranteed reload (e.g. after a WebSocket
    /// event), call `reset()` and then spawn the fetch manually.
    pub fn reset(&self) {
        self.items.set(Vec::new());
        self.has_more.set(true);
        self.ever_loaded.set(false);
        self.loading.set(false);
        self.total_count.set(None);
        self.next_request_offset.set(0);
        self.next_cursor.set(None);
        self.error.set(None);
    }
}

/// Adapt a legacy `(offset, limit)` fetch closure to [`PageRequest`].
pub fn page_fetch_from_tuple<F, Fut>(
    f: F,
) -> impl Fn(PageRequest) -> Fut + Clone + Send + Sync + 'static
where
    F: Fn(u32, u32) -> Fut + Clone + Send + Sync + 'static,
    Fut: Future + Send + 'static,
{
    move |request: PageRequest| f(request.offset, request.limit)
}

/// Create a paginated infinite-scroll hook.
///
/// Encapsulates the common pattern of:
/// - 5 reactive signals (`items`, `has_more`, `ever_loaded`, `loading`, `next_request_offset`)
/// - First-page [`Resource`] pre-loading (both SSR and hydrate — required for
///   hydration contract; see docs/src/02-counter-app-walkthrough/08-realtime-values.md)
/// - [`use_infinite_scroll_with_options`](leptos_use::use_infinite_scroll_with_options)
///   for additional pages (hydrate only)
/// - Offset for the next page: [`Page::next_request_offset`] when the server sets
///   it (DB-row pagination with post-filtering); otherwise `previous_offset + page.len()`
/// - Cursor for the next page: the last page's [`Page::next_cursor`], sent
///   alongside the offset so a server that can't use it still pages by offset
///
/// # Arguments
///
/// * `scroll_el` — [`NodeRef<Div>`] attached to the scrollable container
///   element.  The caller creates this and also passes it to the view's
///   `node_ref`.
/// * `page_size` — number of items per page (passed as `limit` to `fetch`).
/// * `refresh` — bump this signal to reset accumulated items and reload the first page.
/// * `fetch` — async function `PageRequest -> Result<Page<T>, ServerFnError>`.
///   Use [`page_fetch_from_tuple`] to adapt legacy `(offset, limit)` fetchers.
pub fn use_paged_infinite_scroll<T, Fut, F>(
    scroll_el: NodeRef<Div>,
    page_size: u32,
    refresh: Signal<u32>,
    fetch: F,
) -> UsePagedInfiniteScroll<T>
where
    T: Clone + Serialize + DeserializeOwned + Send + Sync + 'static,
    Fut: Future<Output = Result<Page<T>, ServerFnError>> + Send + 'static,
    F: Fn(PageRequest) -> Fut + Send + Sync + Clone + 'static,
{
    let items = RwSignal::new(Vec::<T>::new());
    let has_more = RwSignal::new(false);
    let ever_loaded = RwSignal::new(false);
    let loading = RwSignal::new(false);
    let total_count = RwSignal::new(None::<u64>);
    let next_request_offset = RwSignal::new(0u32);
    let next_cursor = RwSignal::new(None::<String>);
    let error = RwSignal::new(None::<String>);
    let retry = RwSignal::new(0u32);
    // Keys the first-page Resource. Try again bumps it only when the first page is what
    // failed: refetching page 0 after a failed load-more would reset the rows to page 1.
    let first_page_retry = RwSignal::new(0u32);
    let first_page_failed = StoredValue::new(false);

    let skip_initial_refresh_reset = StoredValue::new(true);
    Effect::new(move || {
        let _ = refresh.get();
        if skip_initial_refresh_reset.get_value() {
            skip_initial_refresh_reset.set_value(false);
            return;
        }
        // Keep prior rows visible while the Resource refetch completes (no empty flash).
        next_request_offset.set(0);
        next_cursor.set(None);
    });

    let fetch_first = fetch.clone();
    let first_page = Resource::new(
        move || (refresh.get(), first_page_retry.get()),
        move |_| {
            let fetch = fetch_first.clone();
            async move { fetch(PageRequest::new(0, page_size)).await }
        },
    );

    Effect::new(move || {
        if let Some(Err(err)) = first_page.get() {
            // Say why the list is empty instead of reading as a table with no rows.
            error.set(Some(server_fn_error_message(&err)));
            first_page_failed.set_value(true);
            has_more.set(false);
            ever_loaded.set(true);
            items.set(Vec::new());
            return;
        }
        if let Some(Ok(page)) = first_page.get() {
            first_page_failed.set_value(false);
            error.set(None);
            // Coordinator dedupe returns an empty stub (`stale_page` with has_more=true).
            // Never apply it: on a non-empty list it would wipe rows; on an empty list it
            // would flip has_more back to true and re-arm the scroll loader → empty flash.
            let looks_like_stale_stub =
                page.items.is_empty() && page.has_more && page.total_count.is_none();
            if looks_like_stale_stub {
                return;
            }
            has_more.set(page.has_more);
            ever_loaded.set(true);
            if let Some(count) = page.total_count {
                total_count.set(Some(count));
            }
            items.set(page.items.clone());
            next_request_offset.set(page.next_request_offset.unwrap_or(page.items.len() as u32));
            next_cursor.set(page.next_cursor.clone());
        }
    });

    let skip_first_retry = StoredValue::new(true);
    Effect::new(move || {
        let _ = retry.get();
        if skip_first_retry.get_value() {
            skip_first_retry.set_value(false);
            return;
        }
        if first_page_failed.get_value() {
            first_page_failed.set_value(false);
            first_page_retry.update(|n| *n = n.wrapping_add(1));
        }
    });

    #[cfg(not(feature = "hydrate"))]
    Effect::new(move || {
        loading.set(first_page.get().is_none());
    });

    #[cfg(feature = "hydrate")]
    {
        use leptos_use::{use_infinite_scroll_with_options, UseInfiniteScrollOptions};

        let load_more_failed = StoredValue::new(false);
        let load_more =
            {
                let fetch = fetch.clone();
                move || {
                    let fetch = fetch.clone();
                    async move {
                        if !has_more.get_untracked() || load_more_failed.get_value() {
                            return;
                        }
                        // First page is owned by the Resource; never load-more at offset 0
                        // (refresh resets offset to 0 while keeping rows — extending would
                        // duplicate or apply stale stubs and flash).
                        let request_offset = next_request_offset.get_untracked();
                        if request_offset == 0 {
                            return;
                        }
                        let request = PageRequest::new(request_offset, page_size)
                            .with_cursor(next_cursor.get_untracked());
                        match fetch(request).await {
                            Ok(page) => {
                                let looks_like_stale_stub = page.items.is_empty()
                                    && page.has_more
                                    && page.total_count.is_none();
                                if looks_like_stale_stub {
                                    return;
                                }
                                error.set(None);
                                has_more.set(page.has_more);
                                ever_loaded.set(true);
                                if let Some(count) = page.total_count {
                                    total_count.set(Some(count));
                                }
                                items.update(|existing| existing.extend(page.items.clone()));
                                next_request_offset.set(page.next_request_offset.unwrap_or(
                                    request_offset.saturating_add(page.items.len() as u32),
                                ));
                                next_cursor.set(page.next_cursor.clone());
                            }
                            Err(err) => {
                                // Keep the rows and the offset so Try again fetches this page.
                                load_more_failed.set_value(true);
                                ever_loaded.set(true);
                                error.set(Some(server_fn_error_message(&err)));
                            }
                        }
                    }
                }
            };

        // Try again after a failed load-more fetches the same page; a failed first
        // page refetches through `first_page_retry` above.
        let skip_initial_retry = StoredValue::new(true);
        {
            let load_more = load_more.clone();
            Effect::new(move || {
                let _ = retry.get();
                if skip_initial_retry.get_value() {
                    skip_initial_retry.set_value(false);
                    return;
                }
                if load_more_failed.get_value() {
                    load_more_failed.set_value(false);
                    error.set(None);
                    leptos::task::spawn_local_scoped(load_more());
                }
            });
        }
        Effect::new(move || {
            // A refresh starts over, so a stuck load-more no longer applies.
            let _ = refresh.get();
            load_more_failed.set_value(false);
        });

        let hook_loading = use_infinite_scroll_with_options(
            scroll_el,
            move |_| load_more(),
            UseInfiniteScrollOptions::default().distance(10.0),
        );

        Effect::new(move || {
            // Ignore load-more loading pulses when there is nothing more to fetch.
            // Empty tables keep the sentinel in view, so leptos_use would otherwise
            // toggle loading every frame and flash the DataTable empty overlay.
            let load_more_busy = has_more.get() && hook_loading.get();
            loading.set(first_page.get().is_none() || load_more_busy);
        });
    }

    UsePagedInfiniteScroll {
        items,
        has_more,
        loading,
        ever_loaded,
        total_count,
        next_request_offset,
        next_cursor,
        error,
        retry,
        scroll_el,
    }
}
