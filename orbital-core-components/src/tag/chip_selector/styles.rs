pub fn chip_selector_styles() -> &'static str {
    r#"
.orbital-chip-selector {
    width: 100%;
    min-width: 0;
}

.orbital-chip-selector .orbital-tag-picker-group {
    flex: 1 1 100%;
    min-width: 0;
}

.orbital-chip-selector .orbital-tag-picker-input {
    min-width: 96px;
}

.orbital-chip-selector__chip-content {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--orb-space-inline-xs);
    min-width: 0;
}

.orbital-chip-selector__chip-avatar {
    display: inline-flex;
    line-height: 0;
}

.orbital-chip-selector__persona-row {
    display: flex;
    flex: 1 1 100%;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--orb-space-inline-sm);
    min-width: 0;
    padding: var(--orb-space-block-2xs) 0;
}

.orbital-chip-selector__persona-row .orbital-persona {
    min-width: 0;
    overflow-wrap: anywhere;
}

.orbital-chip-selector__option-secondary {
    margin-left: auto;
    color: var(--orb-color-text-secondary);
    font-size: var(--orb-type-size-xs);
}

.orbital-chip-selector__option-badge {
    display: inline-flex;
    margin-left: auto;
}

.orbital-chip-selector__option-secondary + .orbital-chip-selector__option-badge {
    margin-left: 0;
}

.orbital-chip-selector__selected {
    display: inline-flex;
    min-width: 0;
}

.orbital-chip-selector__read-only-hint {
    padding: var(--orb-space-block-snudge) 0;
    color: var(--orb-color-text-secondary);
    font-size: var(--orb-type-size-sm);
    line-height: var(--orb-type-line-md);
}

.orbital-chip-selector__group-empty {
    display: block;
    padding: var(--orb-space-block-snudge) var(--orb-space-inline-sm);
    color: var(--orb-color-text-secondary);
    font-size: var(--orb-type-size-sm);
    line-height: var(--orb-type-line-md);
}
"#
}
