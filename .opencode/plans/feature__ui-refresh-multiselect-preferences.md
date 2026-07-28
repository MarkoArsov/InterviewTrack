# UI Refresh, Multi-Select Status Filter & Preferences Editor

## Goal
Modernize the app UI with a teal-forward design language and cleaner typography (Teal-inspired), restore status filtering as a one-row multi-select button bar, and add an in-app raw text editor for 3 portfolio files (`non-negotiables.md`, `CV.txt`, `Cover Letter.txt`).

---

## Acceptance Criteria
- Status filter is a horizontally-scrolling one-row button bar (not a dropdown)
- Multi-select: clicking a specific status toggles it on/off; multiple can be active simultaneously
- `All` button clears specific selections and shows everything; selecting any specific status deactivates `All`
- Deselecting the last active specific status auto-reverts to `All`
- UI is updated app-wide (header, controls, table, modals, empty state) with teal accent colors and clean modern typography
- A "Preferences" button in the action bar opens a modal editor
- Editor has tab/segment switcher for 3 files; raw textarea per file; manual Save + Cancel
- Missing portfolio folder/files are auto-created with starter templates on first load
- All existing features remain intact (search, sorting, create/edit/delete, external links, reload, CV folder open)

---

## Scope

### In
- Replace `StatusFilter` dropdown with multi-select button bar component
- Change filter state in `App.tsx` from `string` to `Set<ApplicationStatus>`
- Full visual refresh: teal color system, Inter font family, consistent spacing/radii
- New `PreferencesModal.tsx` component with tabbed raw text editing
- New Electron IPC: `portfolio:resolve`, `portfolio:loadFile`, `portfolio:saveFile`
- New `portfolioHandlers.ts` in electron for path resolution + read/write + auto-create
- Update `preload.ts` and `vite-env.d.ts` with new API surface
- Update `tailwind.config.js` with teal palette and Inter font
- Update `index.css` with Inter Google Font import and teal CSS variables

### Out
- Markdown preview / rich text editing
- Editing PDF files (only `.md` and `.txt`)
- Dark mode
- Version history for portfolio files
- Schema changes to application records

---

## Key Decisions
- **D1**: Multi-select status filter as one-row pill buttons with `overflow-x-auto`
- **D2**: `All` is mutually exclusive with specific statuses; auto-revert when none selected
- **D3**: Teal accent (`teal-600`/`teal-700`) for primary actions and active states; neutral `slate` for structure
- **D4**: Typography: Inter (body + display) via Google Fonts — clean, modern, enterprise-grade
- **D5**: Preferences editor is a modal (not a separate view), raw textarea per file, manual Save/Cancel
- **D6**: Editor manages exactly `non-negotiables.md`, `CV.txt`, `Cover Letter.txt`
- **D7**: Portfolio path resolution reuses existing candidate order from `shell:openPortfolioFolder`; fallback creates `~/Documents/InterviewTrack/Portfolio`
- **D8**: Dirty-state confirmation prompt on close if unsaved changes exist

---

## Implementation Contract

### New IPC Channels

```typescript
// Main process handlers
'portfolio:resolve'   -> () => string                    // Returns resolved portfolio directory path
'portfolio:loadFile'  -> (filename: string) => string    // Returns file content (UTF-8)
'portfolio:saveFile'  -> (filename: string, content: string) => void

// Allowed filenames (validated in main process):
// 'non-negotiables.md', 'CV.txt', 'Cover Letter.txt'
```

### Updated Window API (vite-env.d.ts)

```typescript
interface Window {
  api: {
    // ... existing methods unchanged ...
    resolvePortfolioPath: () => Promise<string>
    loadPortfolioFile: (filename: string) => Promise<string>
    savePortfolioFile: (filename: string, content: string) => Promise<void>
  }
}
```

### StatusFilter New Props

```typescript
interface StatusFilterProps {
  statuses: ApplicationStatus[]       // STATUS_OPTIONS
  selected: Set<ApplicationStatus>    // currently active statuses (empty = All)
  onChange: (next: Set<ApplicationStatus>) => void
}
```

### Starter Templates (auto-created when missing)

**non-negotiables.md:**
```
# Non-Negotiables
These are hard requirements. Fail any = Do Not Apply.

- **Remote Work**: Position must be fully remote
- **Location**: Must not exclude candidates from North Macedonia
- **Salary**: Minimum EUR 4,500/month (or equivalent)

# Preferences
These improve the score but are not dealbreakers.

- **Team Size**: Prefer smaller teams / startup environment
- **Autonomy**: High ownership, less bureaucracy
- **Flexibility**: Flexible hours, async-friendly culture
- **Tech Stack**: Aligned with my experience = higher success chance
```

**CV.txt:** `(empty file)`

**Cover Letter.txt:** `(empty file)`

---

## Implementation Steps

### Step 1: Typography + color tokens
- **`index.css`**: Replace Google Fonts import with `Inter` (weights 400, 500, 600, 700). Add teal CSS variables (`--color-primary: teal-600`, `--color-primary-hover: teal-700`). Remove old `--app-sand` / `--app-ink` variables. Update body font-family to Inter.
- **`tailwind.config.js`**: Replace `fontFamily.display` and `fontFamily.body` with Inter. Add `colors.primary` mapped to teal shades. Update `boxShadow.card` to softer/subtler value.

### Step 2: Multi-select status filter component
- **`StatusFilter.tsx`**: Full rewrite. Accept `statuses`, `selected` (Set), `onChange` props. Render one-row `overflow-x-auto` scrollable container. Render `All` button + one button per status. `All` is active when `selected` is empty. Click `All` → call `onChange(new Set())`. Click specific status → toggle in/out of set; if result is empty, revert to empty set (All). Style active buttons with teal bg; inactive with bordered outline.

### Step 3: Update filter state in App.tsx
- **`App.tsx`**: Replace `statusFilter: string` state with `selectedStatuses: Set<ApplicationStatus>`. Update `statusFiltered` memo: if set is empty, pass all; otherwise filter to `app.status in set`. Update `handleStatusChange` on filter. Update empty-state condition check (`selectedStatuses.size > 0` instead of `statusFilter !== 'All'`). Remove old `statusFilters` const. Pass new props to `StatusFilter`.

### Step 4: Visual refresh — header + controls bar
- **`App.tsx`**: Update header classes — white bg with subtle bottom border, teal accent on app name or count badges. Update control bar layout: search bar on left, buttons on right. Primary action button ("+ New Application") uses teal bg. Secondary buttons (Refresh, Open CV Folder, Preferences) use outlined style. Add new "Preferences" button that opens preferences modal.

### Step 5: Visual refresh — table
- **`ApplicationTable.tsx`**: Update wrapper classes — cleaner border radius, subtle shadow. Header row: light gray bg (`bg-gray-50`), teal text on active sort column. Sortable header buttons: teal hover state. Status dropdown in rows: keep colored badges, but refine with teal-consistent palette. Score badges: keep traffic-light colors, refine borders. Row hover: very subtle teal tint (`hover:bg-teal-50/30`).

### Step 6: Visual refresh — modals + empty state
- **`ApplicationModal.tsx`**: Update border/shadow classes. Primary save button → teal bg. Delete button stays rose. Input/textarea focus ring → teal (`focus:border-teal-400 focus:ring-teal-100`). Range slider accent → teal.
- **`EmptyState.tsx`**: Update border/text styles. Action button → teal.
- **`SearchBar.tsx`**: Update border/focus colors to match system.

### Step 7: Portfolio path resolver + file handlers (Electron)
- **New file `electron/portfolioHandlers.ts`**:
  - `resolvePortfolioPath()`: Use same candidate array as `shell:openPortfolioFolder` handler. If none found, create fallback at `path.join(app.getPath('home'), 'Documents', 'InterviewTrack', 'Portfolio')` with `mkdirSync recursive`. Return resolved path.
  - `loadPortfolioFile(filename)`: Validate filename is in allowlist. Read from `resolvePortfolioPath()/filename`. If file missing, create with starter template content, then return that content.
  - `savePortfolioFile(filename, content)`: Validate filename. Write UTF-8 to `resolvePortfolioPath()/filename`.
  - Filename allowlist: `['non-negotiables.md', 'CV.txt', 'Cover Letter.txt']`
- **Refactor `main.ts`**: Extract the candidate-path array into a shared helper (or import from portfolioHandlers) so `shell:openPortfolioFolder` and `portfolio:resolve` use the same logic. Register 3 new IPC handlers.

### Step 8: Update preload + types
- **`preload.ts`**: Add `resolvePortfolioPath`, `loadPortfolioFile`, `savePortfolioFile` to exposed API.
- **`vite-env.d.ts`**: Add corresponding typed methods to `Window.api`.

### Step 9: Preferences modal component
- **New file `components/PreferencesModal.tsx`**:
  - Props: `isOpen`, `onClose`.
  - State: `activeTab` (one of the 3 filenames), `files` map of `{ [filename]: { content: string, original: string, loading: boolean } }`, `saving`, `error`, `portfolioPath`.
  - On open: call `resolvePortfolioPath()` to get + display path. Load all 3 files via `loadPortfolioFile()`. Store both `content` (editable) and `original` (for dirty check).
  - Tab switcher: 3 buttons in a row, active tab uses teal style.
  - Body: full-width monospace `<textarea>` for active tab's content.
  - Footer: display resolved portfolio path (small muted text). Cancel + Save buttons. Save calls `savePortfolioFile()` for each dirty file. On close with dirty state → `window.confirm()` prompt.
  - Error handling: surface load/save errors inline.

### Step 10: Wire preferences modal into App.tsx
- **`App.tsx`**: Add `preferencesOpen` state. Add "Preferences" button in action bar (between "Open CV Folder" and "+ New Application"). Render `<PreferencesModal isOpen={preferencesOpen} onClose={() => setPreferencesOpen(false)} />`.

### Step 11: Build verification
- Run `npm run build` in `App/` to confirm TypeScript compilation + Vite bundle + electron-builder all pass with no errors.

---

## Risks / Edge Cases
- **Empty set edge case**: If user rapidly toggles statuses, ensure set state updates are consistent (use functional setState)
- **Portfolio path drift**: `openPortfolioFolder` and editor must resolve to the same directory — extract shared resolver
- **File permission errors**: Save may fail due to OS lock or permissions — surface error clearly, keep draft in memory
- **Large CV text**: Long files may cause slow re-renders — textarea is inherently efficient but avoid unnecessary parent re-renders
- **Unsaved changes on close**: Must prompt before dismissing modal if any file is dirty
- **Missing Inter font offline**: Electron app loads Google Fonts — if offline, falls back to system sans-serif (acceptable)
- **Horizontal scroll on status bar**: Very narrow windows must not clip buttons — `overflow-x-auto` with `flex-nowrap`

---

## Validation / Testing Strategy
- **Multi-select filter**: Click each status, verify toggle on/off. Click All, verify clears. Deselect last, verify reverts to All. Combine with search + sort.
- **Visual check**: Verify teal accent appears on primary buttons, active filters, sort headers, modal actions, focus rings. Verify Inter font loads.
- **Preferences editor**: Open modal, verify 3 tabs load. Edit text, switch tabs (content preserved). Save, reopen, verify persistence. Close with unsaved → confirm prompt. Close without changes → no prompt.
- **Auto-create**: Delete portfolio folder. Open preferences. Verify folder + files created with templates.
- **Path consistency**: Open preferences (note displayed path). Click "Open CV Folder". Verify same folder opens.
- **Existing features**: Full regression — create app, edit, delete, search, sort, status change inline, external link, refresh, reload.
- **Build**: `npm run build` passes. Generated installer works.

---

## DoD Checklist
- [ ] Multi-select status filter works with All/toggle/revert logic
- [ ] Teal design tokens applied across all components
- [ ] Inter font loads and renders correctly
- [ ] Preferences modal loads/saves all 3 portfolio files
- [ ] Auto-create fallback works for missing portfolio folder/files
- [ ] Dirty-state close confirmation works
- [ ] Portfolio path is consistent between editor and "Open CV Folder"
- [ ] All existing features verified working (no regressions)
- [ ] `npm run build` succeeds with no TS/bundle errors
