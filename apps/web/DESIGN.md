# Circle Web Design System

The source of truth for every visual decision in `apps/web`. A value that is not here does not
appear in `src/styles/`; add the token first, then use it.

## 0. Research Log

- Embedded refs: shortlisted `cal`, `intercom`, `linear.app`; picked `taste-skill` + `cal` because
  a neutral, monochrome, self-hosted tool is the closest kin to a self-hosted voice room. Taken:
  the grayscale palette with an ink-filled primary button, 8 and 12 px radii, label above input.
  Not taken: Cal Sans and Inter (no external fonts here), ring shadows (borders only, section 7).
- Real-product screens: 3 queries, 6 screens viewed (Google Meet, Whereby, Dyte, Zoom, Teams,
  Clubhouse). Grammar taken: pre-join is one centred column with a labelled name field and one
  button; being alone in a room is an empty state that offers the share link; people are rows with
  a "you" marker and a trailing mic-off glyph; mute sits at the leading edge of one control bar and
  Leave at the trailing edge in the destructive style.
- Layout patterns: `cover`, `supporting-pane`, `scroll-body-shell` (section 4).
- Skipped lanes: generated concept images. The brief fixes the direction (a quiet voice room,
  system fonts, no external assets), so no image is needed as a fidelity contract.

## 1. Atmosphere & Identity

A quiet room. Nothing moves and nothing competes: the page is gray on gray, and the only colour is
the state of a connection. The signature is that restraint. Green, amber, and red appear only
where they report whether someone can be heard.

## 2. Color

| Role           | Token               | Light     | Dark      | Usage                                     |
| -------------- | ------------------- | --------- | --------- | ----------------------------------------- |
| Surface/page   | `--color-page`      | `#f4f4f6` | `#101113` | Page background                           |
| Surface/panel  | `--color-panel`     | `#fcfcfd` | `#18191c` | Chat log, inputs, quiet buttons           |
| Text/primary   | `--color-ink`       | `#1b1c1f` | `#ededf0` | Headings, body                            |
| Text/secondary | `--color-ink-muted` | `#585b64` | `#a4a7b1` | Hints, times, placeholders, disabled text |
| Border/line    | `--color-line`      | `#dddee3` | `#2c2e33` | Panel edges, dividers                     |
| Border/control | `--color-edge`      | `#84878f` | `#757882` | Input and button edges (3:1)              |
| Accent         | `--color-accent`    | `#1b1c1f` | `#ededf0` | Fill of the one primary action            |
| On accent      | `--color-on-accent` | `#fcfcfd` | `#131416` | Label on the accent fill                  |
| Status/success | `--color-success`   | `#17794a` | `#4cc38a` | Connected                                 |
| Status/warning | `--color-warning`   | `#8a5300` | `#e5b454` | Connecting, reconnecting, audio blocked   |
| Status/danger  | `--color-danger`    | `#b42318` | `#ff8f85` | Failed connection, errors, Leave          |
| Focus          | `--color-focus`     | `#1f5fd6` | `#8ab4ff` | Focus ring, text selection                |

Washes are one ink mixed into the panel surface, so each is a solid colour: `--wash-hover` (ink
6%), `--wash-disabled` (ink 8%), `--wash-active` (ink 14%), `--wash-danger` (danger 12%). The
accent fill has its own pair, `--accent-hover` and `--accent-active` (on-accent 14% and 26% mixed
into the accent). `--color-selection` is focus at 28%.

Rules

- The accent is the ink itself and fills only the screen's primary action.
- Status colours mean one thing each and always sit beside a text label; nothing is carried by
  colour alone.
- A pressed toggle is a wash plus a changed glyph, never a coloured edge.
- The theme follows `prefers-color-scheme`. There is no in-app switch.
- Measured contrast, both themes: body text 15:1 or more, secondary text 5:1 or more on every
  surface and wash, control edges 3.2:1 or more, status text 4.9:1 or more.

## 3. Typography

One family: `system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", "Noto Sans", sans-serif`.
No web fonts, so nothing loads from another host. Two weights: 400 and 600.

| Level   | Token            | Size             | Weight | Line height | Usage                               |
| ------- | ---------------- | ---------------- | ------ | ----------- | ----------------------------------- |
| Display | `--text-display` | 2.25rem (36px)   | 600    | 1.15        | Home title                          |
| Title   | `--text-title`   | 1.75rem (28px)   | 600    | 1.2         | Screen title                        |
| Heading | `--text-heading` | 1.375rem (22px)  | 600    | 1.3         | Region heading                      |
| Body    | `--text-body`    | 1.0625rem (17px) | 400    | 1.5         | Default text, inputs, button labels |
| Small   | `--text-small`   | 0.9375rem (15px) | 400    | 1.45        | Hints, times, state labels          |

Each heading step, and Heading to Body, is 1.27x or more. Small differs from Body by size and by
the secondary ink. Field labels and button labels are Body at weight 600. Times use tabular
numerals. Prose blocks stop at 34rem, about 65 characters. Times are written in English to match
the interface, in the 12 or 24 hour habit of the person's own locale.

## 4. Spacing & Layout

Base 4px: `--space-1` 0.25rem, `--space-2` 0.5rem, `--space-3` 0.75rem, `--space-4` 1rem,
`--space-5` 1.25rem, `--space-6` 1.5rem, `--space-8` 2rem, `--space-10` 2.5rem, `--space-12` 3rem.
Inside a group the gap is `--space-2` or `--space-3`; between groups it is at least twice that.

Sizes: `--size-control` 2.75rem (44px, every button and input), `--size-form` 26rem (pre-join
column), `--size-call` 22rem (people and controls column), `--size-room` 64rem (room shell),
`--size-prose` 34rem.

One breakpoint, named for the layout state: wide is `min-width: 48rem`. One height gate: tall is
`min-height: 38rem`.

- Layout: home, pre-join, and notice screens - one task centred between the header and the bottom
  edge -> cover (https://github.com/changeroa/StyleGallery/blob/main/patterns/viewport-shell/cover.md);
  scroll owner: document; anti-patterns: colour or borders in the layout rule, using layout to
  repair unclear markup order.
- Layout: joined room - the call (people and controls) beside its chat when wide, stacked when
  narrow -> supporting-pane
  (https://github.com/changeroa/StyleGallery/blob/main/patterns/split-sidebar/supporting-pane.md);
  scroll owner: `.chat__log` for chat and `.people__list` when the list outgrows its space,
  document when the window is not tall or cannot fit the minimum; anti-patterns: a visual order
  that differs from DOM order, a region that clips when the window is short.
- Layout: chat panel - heading and composer stay put while messages scroll -> scroll-body-shell
  (https://github.com/changeroa/StyleGallery/blob/main/patterns/viewport-shell/scroll-body-shell.md);
  scroll owner: `.chat__log`; anti-patterns: a scroll child that cannot shrink, a second scroller
  with no named job.

The split uses a media query instead of the pattern's auto-fit columns, because the row structure
changes with it. In a tall window the shell is as tall as the viewport and the log scrolls. The
log never goes below 8rem: when a small screen cannot fit everything, or the window is not tall,
the page scrolls instead, so nothing is ever clipped. On a narrow screen the people list stops at
`min(12.5rem, 25dvb)` and scrolls. DOM order equals visual order in every mode: title, people,
controls, chat.

Text wraps anywhere, and every grid track is `minmax(0, 1fr)` or a fixed size, so one long word
never widens the page. Buttons, state labels, and times keep their own width inside a row and
never exceed it; a button label too long for its row wraps instead of clipping.

The log follows the latest message for someone who is at its end, including when the log itself
shrinks (a rotated phone, an on-screen keyboard). Someone reading earlier messages is left where
they are until they send one.

## 5. Components

Anatomy follows shadcn/ui, restyled with the tokens above.

- **Button** (shadcn Button): `primary` (accent fill), `secondary` (panel fill, control edge),
  `danger` (panel fill, danger ink). States: hover and pressed are washes, `focus-visible` is the
  focus ring, disabled is `--wash-disabled` with secondary ink. A button whose label changes stacks
  both labels in one grid cell, so its box is the same in every state.
- **Toggle** (shadcn Toggle): a secondary button with `aria-pressed`. Pressed is `--wash-active`
  plus the other glyph (mic, mic-off). Its label never changes.
- **Field** (shadcn Label + Input): label above, error below in danger ink, `aria-invalid` and
  `aria-describedby` set with the error. The line under the field is always reserved.
- **Panel** (shadcn Card): panel surface, line border, `--radius-panel`. Used for the chat log
  only; single-task screens sit directly on the page with no box.
- **Person row**: name, "(you)" for self, then a trailing state: a status dot with its label, or
  the mic-off glyph with "Muted" for self. Rows are divided by one hairline.
- **Chat entry**: sender and time on one line, text under it; unbroken text wraps anywhere.
- **Icon**: Lucide, one stroke width, drawn from the sprite in `index.html`. Decorative next to a
  label, so `aria-hidden`.

### Screen briefs

| Screen      | Primary action | Priorities 1-3                              | Left out on purpose                                           |
| ----------- | -------------- | ------------------------------------------- | ------------------------------------------------------------- |
| Home        | Create room    | Title, what the button does, the button     | Feature list, illustration, join-by-code field, footer links  |
| Pre-join    | Join           | Title, name field, the button               | Device pickers, mic meter, avatar, terms text                 |
| Joined room | Send           | Who is here and their state, controls, chat | Avatars, speaking indicators, timestamps on people, a toolbar |
| Notice      | The one fix    | What happened, why, the fix                 | Error codes, illustrations, a second explanation              |

In the joined room voice needs no action, so the one command a person repeats is sending a
message. Mute is a state toggle, Leave is destructive, and Copy link is a utility that sits with
the people it invites. Reference products: Whereby and Google Meet for pre-join, Zoom for person
rows, Google Meet for the chat panel.

### Room page states

| State, and what decides it                              | The user sees                                                         | Next action                           | Requests that run                                         | Must not show or run                 | Leaves by                          |
| ------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------- | --------------------------------------------------------- | ------------------------------------ | ---------------------------------- |
| Invalid link: `parseRoomId` fails                       | "This room link is not valid"                                         | Go to home                            | none                                                      | The name form                        | Home                               |
| Pre-join: valid link, no call                           | Name form with the remembered name                                    | Join                                  | none                                                      | People, "Connected"                  | Submit                             |
| Name refused: validation fails on submit                | The typed name kept, the cause under the field                        | Edit                                  | none                                                      | A mic prompt, a cleared field        | Submit again                       |
| Joining, microphone: `getUserMedia` pending             | Locked form, "Allow microphone access in the browser prompt."         | Cancel                                | `getUserMedia`                                            | The room, an error                   | Prompt answered, Cancel            |
| Joining, server: config, socket, or welcome pending     | Locked form, "Connecting to the server..."                            | Cancel                                | `GET /api/config` (10 s limit), socket, join (15 s limit) | A second join, "Connected"           | Welcome, failure, deadline, Cancel |
| Microphone refused or missing                           | The cause, how to allow it, the HTTPS or localhost rule               | Try again, except on an insecure page | none until retry                                          | The room                             | Try again, Home                    |
| Server unreachable: config failed or no welcome in time | "Can't reach the server" and the cause                                | Retry                                 | none until retry                                          | An empty room, "You left"            | Retry, Home                        |
| Joined                                                  | People with a state each, chat, controls                              | Send                                  | Signaling, peer connections                               | The form, a spinner                  | Leave, failure                     |
| Joined and alone                                        | Own row, "You're the only one here. Share the link to invite people." | Copy link                             | none                                                      | An error, an empty list              | Someone joins                      |
| Audio blocked: `play()` refused                         | "Your browser blocked audio, so you can't hear the room yet."         | Click to enable audio                 | none                                                      | Silence with no cause                | Click                              |
| Room full: server error `room-full`                     | "This room is full"                                                   | Try again                             | none until retry                                          | The room                             | Try again, Home                    |
| Outdated: server error `version-mismatch`               | "Please reload: Circle was updated"                                   | Reload                                | none                                                      | Rejoin, which cannot help            | Reload                             |
| Disconnected: socket closed or never opened             | "Disconnected" and the cause                                          | Rejoin                                | none until rejoin                                         | The old people list, an enabled Send | Rejoin, Home                       |
| Left: the user pressed Leave                            | "You left the room"                                                   | Rejoin                                | Leave sent, mic stopped                                   | A live mic, remote audio             | Rejoin, Home                       |

Each join attempt owns one abort signal. A microphone or config answer for a cancelled attempt is
dropped and its stream stopped. The form is locked while an attempt runs, so one press sends one
request. Reloading or opening the link cold shows pre-join with the remembered name; a call cannot
be restored. Leaving the page by Back, the wordmark, or closing the tab ends the call.

## 6. Motion & Interaction

No positional motion. State changes paint in the same frame; nothing transitions. The one
animation is the spinner in the Join button, which appears after one second of waiting and rotates
on `transform`. Under `prefers-reduced-motion` it stops rotating and pulses its opacity instead.

## 7. Depth & Surface

Borders only. A panel is the panel surface with a 1px line border on the page surface. No shadows,
no blur, no gradients.

| Token              | Value   | Usage           |
| ------------------ | ------- | --------------- |
| `--radius-control` | 0.5rem  | Buttons, inputs |
| `--radius-panel`   | 0.75rem | Chat log        |
| `--radius-full`    | 999px   | Status dot      |

## 8. Accessibility Constraints & Accepted Debt

WCAG 2.2 AA: text 4.5:1, control edges and glyphs 3:1, a 2px focus ring offset 2px on every
control, 44px targets, every action reachable by keyboard in reading order, one readable column at
320 CSS px, live regions for the room status and the chat log. Enter in the composer uses native
form submission, so an IME composition is never sent early. A page heading takes focus when its
screen appears so reading starts there; it is not a control and draws no ring.

| Item                                                                    | Location    | Why accepted                                                                                                               | Owner / Exit                                            |
| ----------------------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Server error codes that do not end the call (`lastError`) are not shown | Joined room | They also fire on a harmless race when a peer leaves mid-negotiation, so showing them would report a fault that is not one | Revisit if the server gains a code a person must act on |

## 9. Ideal State & Gap Ledger

Sources applied: the WCAG 2.2 AA criteria in section 8 and the build rules this file encodes. The
platform guideline sets (Apple HIG, Material 3) were not read in full for this short system.

- Host, first visit: the title says what the page is for and one button makes the room.
- Guest, joining from a link: one field and one button; the microphone prompt is announced before
  it appears; every refusal names its cause and the fix.
- Anyone, in the room: who is here and whether each connection works is read first; being muted
  is visible without colour; chat keeps its place while messages arrive.
- Anyone, after a drop: one press rejoins with the same name.

Found by driving the built app in a headless WebKit view against a fixture server, with a
synthetic stream in place of the microphone.

| ID  | Screen / state                                | Gap                                                                                                                 | Rule broken                                               | Fix                                                                                               | Proof                                                                 | Status |
| --- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------ |
| G1  | Every screen after a change                   | A focus ring boxed the page heading                                                                                 | The ring marks controls                                   | No outline on a programmatic focus target                                                         | Captures before and after                                             | Closed |
| G2  | Chat                                          | Times followed the machine's locale inside an English interface                                                     | One language per screen                                   | English wording, locale's hour habit                                                              | Capture shows "6:45 AM"                                               | Closed |
| G3  | Chat, window narrows                          | The log stayed at its top and hid the newest message                                                                | Scroll position survives a change                         | The log remembers that it is following and re-pins on resize                                      | Gap to end 0 after shrinking 655px to 273px; history reader not moved | Closed |
| G4  | Room, 320 by 700, ten people                  | The log was crushed to 42px                                                                                         | A layout survives content stress                          | The log keeps 8rem and the page scrolls                                                           | Log 126px, page scrolls 68px, composer reachable                      | Closed |
| G5  | Notice, config HTTP error                     | The body said the server answered under a title saying it cannot be reached                                         | The message fits the cause                                | Reworded                                                                                          | Notice text read back                                                 | Closed |
| G6  | All screens                                   | Tab traversal by key press, and the focus ring on buttons, were not observed: the test view does not tab to buttons | Every action is reachable by keyboard with a visible ring | None needed in code; order is DOM order with native controls, and buttons use the one focus rule  | Final v1 check in a browser that tabs to buttons                      | Open   |
| G7  | Every screen, 320 wide                        | One long unbroken word widened the page to about 4000px                                                             | One readable column at 320px                              | Text wraps anywhere, no grid track is sized by its content, and atomic items keep a bounded width | Rendered lint with a stress token at 320: 0 errors                    | Closed |
| G8  | Room composer, long label                     | A long Send label pushed the row 18px past the edge, and wrapped button labels were set too tight                   | A layout survives content stress                          | The row wraps, and button line height is 1.3                                                      | Rendered lint: 0 errors, 0 warnings                                   | Closed |
| G9  | Chat, resize in the same instant as a message | The log stopped following: a scroll event delivered after the size change was read as the reader leaving            | Scroll position survives a change                         | A scroll event counts only once the size watcher has seen the log's new size                      | Unit test for the ordering; live race 3 of 3 on the latest message    | Closed |
