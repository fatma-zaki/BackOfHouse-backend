# Back Of House — Mobile

Flutter app for [Back Of House](https://backofhouse.space/), Saudi Arabia's professional events community.

| | |
|---|---|
| Flutter / Dart | 3.47.4 / 3.13.3 (stable) |
| Platforms | Android, iOS |
| State / routing | Riverpod 3 · go_router |
| Languages | English, Arabic (RTL) |

## Getting started

```bash
flutter pub get
flutter run --dart-define-from-file=config/dev.json
```

`config/dev.json` sets `USE_MOCK_DATA=true`, so the app runs without a backend. Any
well-formed email signs in as an individual; the password `wrongpass1` exercises the
error path. Sign up as **Company** to see the company area, or as an individual with
**I'm currently a student** to apply to co-op training.

## Environments

| File | `APP_ENV` | Mock data | Network logging | API |
|---|---|---|---|---|
| `config/dev.json` | dev | on | on | — |
| `config/dev-api.json` | dev | off | on | local backend, `http://10.0.2.2:3000/api/app/v1` |
| `config/staging.json` | staging | off | on | `https://backofhouse.space/api/app/v1` |
| `config/prod.json` | prod | off | off | `https://backofhouse.space/api/app/v1` |

These files are committed and **must not contain secrets**. For a machine-specific
override, create `config/local.json` (git-ignored).

`API_BASE_URL` is the root of the app surface (`contracts/app/openapi.yaml`); endpoint
paths in `ApiEndpoints` are relative to it. Every feature talks to the API when
`USE_MOCK_DATA` is off.

Release safety, enforced in `AppConfig` whatever the defines say:

- Mock data is served **only in dev**. Staging and prod always use the API; tests and
  goldens build the mock sources directly.
- Network logging is **always off in prod**. When on, it logs one line per request
  (method, path, status, time, and on failure the error `code` and `trace_id`), never
  bodies, headers or query strings.
- A release build without `APP_ENV` counts as **prod**.

### Offline start

The signed-in user is saved in the keychain with the tokens (`TokenStorage`). If the
app starts with no connection (or the request times out), it opens with that saved
user instead of the sign-in screen, and checks with the server when the app returns
to the foreground: a rejected session signs out. Signing out, or a failed token
refresh, wipes the saved user with the tokens.

### Against a local backend

Start `apps/backend` (port 3000), then:

```bash
flutter run --dart-define-from-file=config/dev-api.json
```

`10.0.2.2` is the host machine as seen from the Android emulator; debug builds allow
plain HTTP for it. On the iOS simulator or a desktop build use `http://localhost:3000/api/app/v1`
in a `config/local.json`; on a physical phone, use your machine's LAN IP.

### Sessions

Sign in, sign up and phone code return an access and a refresh token, stored in the
keychain / keystore. When a request comes back 401 the app refreshes once
(`TokenRefresher`, single-flight because refresh tokens rotate) and retries; only when the
refresh token is refused does it sign the user out. A 401 on sign in itself means wrong
credentials, never an expired session.

## Releasing

### Version

`pubspec.yaml` holds the version name the stores show (`1.0.0`). The build number
(after `+`) must go up with every upload to either store; pass it when building
instead of editing the file:

```bash
flutter build appbundle --dart-define-from-file=config/prod.json --build-number=7
flutter build ipa       --dart-define-from-file=config/prod.json --build-number=7
```

### Android signing

Release builds are signed with the Play **upload key**; Google re-signs with the app
signing key (Play App Signing). There is no fallback to the debug key: a release
build without the upload key fails.

1. Create the key once, keep the `.jks` outside the repo, and back it up with its
   passwords (losing it means asking Google for an upload key reset):

   ```bash
   keytool -genkey -v -keystore backofhouse-upload.jks -keyalg RSA -keysize 2048 \
     -validity 10000 -alias upload
   ```

2. Copy `android/key.properties.example` to `android/key.properties` (git-ignored)
   and fill it in. On a build server set `ANDROID_KEYSTORE_PATH`,
   `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`
   instead.

App backup is off (`android:allowBackup="false"`): the session lives in the keystore,
which does not survive a restore to another device.

### Crash reporting

Firebase Crashlytics, in **staging and prod builds only** (`CrashReporting`). It reports
uncaught Flutter and platform errors with the environment and the member's id, never
a name, email or phone. Errors the UI already handles (offline, validation, 409) are
not sent.

The Firebase project settings are `--dart-define`s in `config/staging.json` and
`config/prod.json` (`FIREBASE_API_KEY`, `FIREBASE_PROJECT_ID`,
`FIREBASE_MESSAGING_SENDER_ID`, `FIREBASE_ANDROID_APP_ID`, `FIREBASE_IOS_APP_ID`).
They identify the app to Firebase and are not secrets. While they are empty the app
builds and runs normally and reports nothing; no `google-services.json` or
`GoogleService-Info.plist` is needed.

### Push notifications

Firebase Cloud Messaging, in **every build that carries the Firebase settings** above
(dev included: the backend decides whether to send). After sign-in the app asks for
permission and registers the phone (`PUT /me/devices`); before sign-out it removes it
(`DELETE /me/devices/{token}`) and deletes the token. A tapped push opens the screen it
is about (`push_routes.dart`); one that arrives while the app is open shows as a snack
bar. Without the settings, or with mock data, nothing is registered.

To turn it on:

1. Fill the `FIREBASE_*` values above for the environment.
2. iOS: upload an APNs key (Apple Developer → Keys) to Firebase → Project settings →
   Cloud Messaging, and enable the Push Notifications capability for
   `space.backofhouse.app` in the Apple Developer portal. `Runner.entitlements`
   already asks for `aps-environment`, and `Info.plist` for the
   `remote-notification` background mode.
3. Backend: set `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL` and `FCM_PRIVATE_KEY` (a service
   account of the same Firebase project); without them nothing is sent (locally the
   pushes are only logged). Pushes go out from the `notifications.deliver` job, so the
   worker must be running.

The app sends FCM registration tokens, which firebase_messaging 17 deprecates in favour
of Firebase Installation IDs; moving needs the backend to send by FID too.

### iOS

`ITSAppUsesNonExemptEncryption` is `false` (HTTPS only), so uploads skip the export
compliance question. Signing uses the team set in Xcode.

## Architecture

```
lib/
  app/
    theme/      Design tokens: colors & tones, typography, spacing, radii, shadows, motion, ThemeData
    router/     Routes, auth guard (pure, unit-tested), shell, route placeholders
  core/
    constants/  AppIcons (Lucide, the only icon set), AppAssets, AppConstants
    device/     Hand-offs to the phone: share sheet, maps, calendar
    extensions/ context.l10n, context.isRtl, context.reduceMotion
    l10n/       ARB files (en, ar), generated localizations, locale controller
    media/      AppImage — widgets never receive raw URLs
    network/    Dio client, auth interceptor, ApiException (typed, not localized)
    utils/      Validators, pagination models
    widgets/    BOH component library — import `core/widgets/widgets.dart`
  features/
    auth/       domain · data (remote + mock sources) · presentation
    design_system/  Component gallery (non-prod route `/design-system`)
```

Data flows **UI → Riverpod provider → Repository (domain interface) → Data source**.
Each feature's data source provider picks the mock or remote implementation from
`AppConfig.useMockData`; nothing above the repository knows which one it got.
The backend contract the remote sources implement is
[docs/api/](docs/api/) (`openapi.yaml` plus conventions and server-side rules).

### Routes (individual member)

| Tab | Routes |
|---|---|
| Home | `/` · `/notifications` |
| Discover | `/discover` · `/events` · `/events/:id` · `/events/:id/registered` · `/opportunities` · `/opportunities/:id` · `/opportunities/:id/apply` · `/professionals` · `/companies` · `/companies/:id` · `/courses` |
| News | `/news` · `/news/:id` (likes and comments) |
| Rewards | `/rewards` · `/rewards/points` · `/rewards/:id` · `/rewards/:id/redeemed` |
| Profile | `/profile` (settings sheet: appearance, language, sign out) · `/profile/edit` · `/profile/verify` · `/applications` |

Signed out: `/auth` (welcome) · `/login` · `/login/phone` · `/register` · `/reset-password`.

### Routes (company account)

Both account types share one shell and one bottom bar (`AppShell`). Companies
get Dashboard · Listings · Suppliers · News · Profile; `AuthGuard` keeps them out
of every individual screen (including Discover), and resolves `/` and `/profile`
to the company's own Dashboard and Profile.

| Tab | Routes |
|---|---|
| Dashboard | `/company` |
| Listings | `/company/opportunities` · `/new` · `/:id` · `/:id/edit` · `/:id/applicants` |
| Suppliers | `/company/supplier-requests` · `/:id` · `/:id/respond` |
| News | shared with individuals |
| Profile | `/company/profile` (portfolio grid inside) · `/company/profile/edit` |

Above the shell: `/company/applicants/:id` · `/company/responses/:id` ·
portfolio forms `/company/portfolio/new` · `/company/portfolio/:id/edit`
(`/company/portfolio` itself redirects to the profile).

Company mock data (`CompanyWorkspaceMock`) seeds sample listings, applicants
and supplier responses so every workflow can be tried. A listing in review
shows a development-only "Simulate approval" action standing in for the Back
Of House review.

Public: `/auth` · `/login` · `/register`. Signed-out users opening a protected link go
to `/auth?from=<link>` and return there after signing in. `/companies/:id` is the
public company profile; the professionals, companies and courses directories still
render `RoutePlaceholderScreen`. Business rules live in
[docs/business-rules.md](docs/business-rules.md). The company-account flow comes next.

### Features

Each feature under `lib/features/<name>/` has `domain/` (models + repository
interface), `data/` (data source interface, mock data source, repository
implementation and providers) and `presentation/` (controllers, screens, widgets).
Mock content is bilingual and follows the selected language; mock state (points
balance, redemptions, registrations, likes, read notifications) lives for the app
session. Remote data sources are marked `TODO(api)` in each `data/` file.

Infinite lists use `PagedNotifier` (`core/utils/paginated.dart`) with
`BOHPagedSliverList`.

## Theme modes

Light is the default; dark is available from Profile → Appearance and is
persisted per device (`ThemeModeController`). Colours are roles on the
`AppColors` theme extension with a `light` and a `dark` palette — read them with
`context.colors` and styled text with `context.text`. Never reference a hex value
in a widget.

## Design system rules

The visual reference is [docs/design/](docs/design/) (open `index.html`; 31 screens
in light/dark × English/Arabic, plus `design-tokens.json`).

- Colors, sizes, radii, shadows and durations come from `app/theme/*` only. Tag and
  status colours are `AppTone` pairs on `AppColors` (`tagViolet`, `statusSuccess`, …).
  The type scale in `AppTypography` is the complete list of font sizes; numbers use
  `context.text.number()` (Poppins, Western digits, in both languages).
- Fonts: Poppins for Latin and numbers, Cairo for Arabic. Letter-spacing is removed
  automatically in Arabic (`context.text`).
- Electric violet (`primary`) is for primary buttons, the active tab, progress and the
  section skew bar (`BOHSkewBar`, never mirrored). Small violet text uses `primaryText`
  (≥ 4.5:1 in both modes, enforced by a test).
- The logo is always the supplied artwork via `BOHLogo` — never retyped.
- Icons come from `AppIcons` (Lucide weight 400); the few filled marks (star,
  verified, saved, quote) are `BOHGlyph`. Directional icons mirror in RTL.
- Use `EdgeInsetsDirectional` / `AlignmentDirectional`. Never uppercase or letter-space
  Arabic (`BOHTag`, `BOHEyebrow` handle this).
- Every tap target is ≥ 44×44; state is never conveyed by colour alone.
- Motion is 200–350ms, eased, and disabled under the OS reduce-motion setting.
- Screens are built only from `core/widgets` components. If a screen needs a new
  visual pattern, add it to the library (and the gallery) first.

Browse every component in both languages and modes at `/design-system` (Profile tab →
Design system in dev builds).

## Localization

Add strings to `lib/core/l10n/arb/app_en.arb` and `app_ar.arb`; `flutter pub get`
regenerates `AppLocalizations`. No user-facing string lives in a widget.

## Checks

```bash
dart format lib test
flutter analyze
flutter test

# Visual renders with real fonts, for design review (OS-dependent, not CI-gated)
flutter test --tags golden --run-skipped --update-goldens   # → test/goldens/renders/
```
