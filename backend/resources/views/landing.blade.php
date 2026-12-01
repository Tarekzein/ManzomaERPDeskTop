@php
    $rtl = $locale === 'ar';
    $other = $rtl ? 'en' : 'ar';
    $features = ['customers', 'sales', 'stock', 'parts', 'purchasing', 'service', 'money', 'reports'];
    $cards = [
        'windows' => 'monitor',
        'mac_arm64' => 'laptop',
        'mac_x64' => 'laptop',
    ];
@endphp
<!doctype html>
<html lang="{{ $locale }}" dir="{{ $rtl ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ __('landing.title') }}</title>
    <meta name="description" content="{{ __('landing.description') }}">
    <meta name="color-scheme" content="light dark">
    <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 34 34'%3E%3Crect width='34' height='34' rx='9' fill='%23485e8b'/%3E%3Cpath d='M9 24V10l8 9 8-9v14' fill='none' stroke='%23fff' stroke-width='3' stroke-linejoin='round' stroke-linecap='round'/%3E%3C/svg%3E">
    <meta property="og:title" content="{{ __('landing.title') }}">
    <meta property="og:description" content="{{ __('landing.description') }}">
    <meta property="og:type" content="website">
    <meta property="og:url" content="{{ url('/') }}">
    <link rel="canonical" href="{{ url('/') }}">
    <link rel="stylesheet" href="{{ asset('css/control-font.css') }}">
    <style>
        :root {
            color-scheme: light dark;
            --paper: #f4f5f8; --sheet: #ffffff; --sheet-2: #f8f9fc; --ink: #202a3b; --ink-2: #49566e; --ink-3: #637086;
            --rule: #e2e6ef; --brand: #485e8b; --brand-hover: #364b75; --brand-soft: #edf1f9; --navy: #192438; --navy-ink: #e7ecf6; --navy-ink-2: #b0bfd6;
            --danger: #b43d4c; --danger-soft: #fceef0; --amber: #936219; --amber-soft: #fbf3e6; --success: #257253; --success-soft: #e9f4ed; --on-brand: #ffffff;
            --shadow: 0 2px 5px #19243806, 0 12px 32px #1924380a; --shadow-lg: 0 24px 60px #0d142140;
            --focus: 0 0 0 2px var(--sheet), 0 0 0 4px var(--brand);
        }
        @media (prefers-color-scheme: dark) {
            :root {
                --paper: #101620; --sheet: #18212f; --sheet-2: #1d2839; --ink: #edf1f8; --ink-2: #bcc8db; --ink-3: #9aaac2;
                --rule: #2c394e; --brand: #8fa6dc; --brand-hover: #b0c2ee; --brand-soft: #26354f; --navy: #0d1421;
                --danger: #f396a4; --danger-soft: #412b38; --amber: #e7bd79; --amber-soft: #3b3327; --success: #91d3ad; --success-soft: #213c35; --on-brand: #101620;
                --shadow: none; --shadow-lg: 0 24px 60px #00000080;
            }
        }
        * { box-sizing: border-box; }
        html { scroll-behavior: smooth; scroll-padding-top: 80px; }
        @media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } * { transition: none !important; } }
        body { margin: 0; background: var(--paper); color: var(--ink); font: 16px/1.65 'Cairo', system-ui, -apple-system, 'Segoe UI', sans-serif; -webkit-font-smoothing: antialiased; }
        a { color: inherit; }
        h1, h2, h3, p, ol, ul { margin: 0; }
        ol, ul { padding: 0; list-style: none; }
        svg { flex: none; }
        .wrap { width: 100%; max-width: 1120px; margin: 0 auto; padding: 0 20px; }
        .skip { position: absolute; inset-inline-start: 16px; top: -60px; z-index: 20; padding: 10px 16px; border-radius: 8px; background: #fff; color: #192438; }
        .skip:focus { top: 12px; }

        header.top { position: sticky; top: 0; z-index: 10; background: var(--navy); color: var(--navy-ink); border-bottom: 1px solid #ffffff14; }
        .bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 64px; }
        .logo { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 18px; text-decoration: none; white-space: nowrap; }
        .logo-mark { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 9px; background: #485e8b; }
        .bar nav { display: flex; align-items: center; gap: 4px; }
        .bar nav a { padding: 8px 12px; border-radius: 8px; font-size: 14px; text-decoration: none; color: var(--navy-ink-2); white-space: nowrap; }
        .bar nav a:hover { color: #fff; background: #ffffff14; }
        .bar a:focus-visible { outline: 2px solid #b0c2ee; outline-offset: 2px; border-radius: 8px; }
        @media (max-width: 760px) { .bar nav a.nav-optional { display: none; } }
        @media (max-width: 400px) { .bar nav a { padding: 8px; font-size: 13px; } .logo { font-size: 16px; } }

        .hero { background: var(--navy); color: var(--navy-ink); padding: 64px 0 200px; }
        .hero-text { max-width: 720px; }
        .hero h1 { margin-bottom: 16px; font-size: clamp(32px, 5.6vw, 54px); line-height: 1.2; font-weight: 700; text-wrap: balance; color: #fff; }
        .hero p { margin-bottom: 28px; color: var(--navy-ink-2); max-width: 58ch; font-size: 18px; text-wrap: pretty; }
        .actions { display: flex; flex-wrap: wrap; gap: 12px; }
        .btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 48px; padding: 0 22px; border-radius: 10px; border: 1px solid transparent; font: inherit; font-size: 15px; font-weight: 600; text-decoration: none; cursor: pointer; transition: background .15s, border-color .15s; }
        .btn:focus-visible { outline: none; box-shadow: var(--focus); }
        .btn-primary { background: #fff; color: #192438; }
        .btn-primary:hover { background: #dfe6f4; }
        .btn-ghost { border-color: #ffffff40; color: #fff; }
        .btn-ghost:hover { background: #ffffff14; }
        .hero .btn:focus-visible { box-shadow: 0 0 0 2px var(--navy), 0 0 0 4px #b0c2ee; }
        .btn-solid { background: var(--brand); color: var(--on-brand); width: 100%; }
        .btn-solid:hover { background: var(--brand-hover); }
        .btn[aria-disabled="true"] { background: var(--sheet-2); color: var(--ink-3); border-color: var(--rule); cursor: not-allowed; }

        /* Product preview: mirrors the app's Today screen, labelled as sample data. */
        .stage { margin-top: -150px; }
        .preview { margin: 0; overflow: hidden; border: 1px solid var(--rule); border-radius: 16px; background: var(--paper); box-shadow: var(--shadow-lg); font-size: 14px; line-height: 1.5; }
        .pv-body { display: grid; gap: 14px; padding: 18px; }
        .pv-card { border: 1px solid var(--rule); border-radius: 12px; background: var(--sheet); padding: 18px; min-width: 0; }
        .pv-head { display: flex; flex-wrap: wrap; align-items: start; justify-content: space-between; gap: 12px; }
        .pv-title { font-size: 22px; font-weight: 700; line-height: 1.3; }
        .pv-sub { color: var(--ink-3); font-size: 13px; }
        .pv-tag { padding: 2px 10px; border-radius: 999px; background: var(--brand-soft); color: var(--brand); font-size: 12px; font-weight: 600; white-space: nowrap; }
        .pv-tag.ok { background: var(--success-soft); color: var(--success); }
        .pv-btns { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--rule); }
        .pv-btn { padding: 7px 14px; border: 1px solid var(--rule); border-radius: 8px; font-size: 13px; font-weight: 600; white-space: nowrap; }
        .pv-btn.main { background: #485e8b; border-color: #485e8b; color: #fff; }
        .pv-stats { display: grid; gap: 14px; grid-template-columns: repeat(4, minmax(0, 1fr)); }
        .pv-stat b { display: block; margin-top: 6px; font-size: 30px; line-height: 1.2; font-variant-numeric: tabular-nums; }
        .pv-stat span { color: var(--ink-2); font-size: 13px; font-weight: 600; }
        .pv-stat.late b { color: var(--danger); }
        .pv-stat.low b { color: var(--amber); }
        .pv-cols { display: grid; gap: 14px; grid-template-columns: 1fr 1fr; }
        .pv-cols strong { display: block; margin-bottom: 10px; }
        .pv-row { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid var(--rule); }
        .pv-row > div { flex: 1; min-width: 0; }
        .pv-row small { display: block; color: var(--ink-3); font-size: 12px; }
        .pv-time { padding: 6px 10px; border-radius: 8px; background: var(--brand-soft); color: var(--brand); font-weight: 600; font-variant-numeric: tabular-nums; }
        @media (max-width: 760px) { .pv-stats { grid-template-columns: 1fr 1fr; } .pv-cols { grid-template-columns: 1fr; } .pv-body { padding: 12px; } .pv-card { padding: 14px; } .pv-extra { display: none; } }

        section.block { padding: 88px 0 0; }
        h2 { margin-bottom: 8px; font-size: clamp(24px, 3.4vw, 34px); line-height: 1.3; text-wrap: balance; }
        .lead { margin-bottom: 32px; color: var(--ink-2); max-width: 62ch; font-size: 17px; text-wrap: pretty; }
        .muted { color: var(--ink-3); font-size: 13px; }

        /* One job moving through connected stages, like water through filter cartridges. */
        .flow { position: relative; display: grid; gap: 20px; grid-template-columns: repeat(5, minmax(0, 1fr)); }
        .flow li:not(:last-child)::before { content: ''; position: absolute; inset-inline: 60px -12px; top: 25px; height: 2px; background: var(--brand); opacity: .35; }
        .flow li { position: relative; }
        .flow-n { display: grid; place-items: center; width: 52px; height: 52px; margin-bottom: 14px; border-radius: 14px; background: var(--sheet); border: 2px solid var(--brand); color: var(--brand); font-weight: 700; font-size: 18px; }
        .flow li:last-child .flow-n { background: var(--brand); color: var(--on-brand); }
        .flow h3, .feature h3, .mode h3 { font-size: 17px; line-height: 1.4; margin-bottom: 4px; }
        .flow p, .feature p, .mode p { color: var(--ink-2); font-size: 15px; }
        @media (max-width: 820px) {
            .flow { grid-template-columns: 1fr; gap: 24px; }
            .flow li:not(:last-child)::before { inset-inline: 25px auto; top: 56px; bottom: -20px; width: 2px; height: auto; }
            .flow li { display: grid; grid-template-columns: 52px 1fr; column-gap: 20px; align-items: start; }
            .flow-n { grid-row: span 2; margin: 0; }
        }

        .features { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border-top: 1px solid var(--rule); }
        .feature { padding-block: 24px; padding-inline-end: 28px; border-bottom: 1px solid var(--rule); }
        @media (max-width: 960px) { .features { grid-template-columns: 1fr 1fr; } }
        @media (max-width: 520px) { .features { grid-template-columns: 1fr; } .feature { padding-block: 18px; padding-inline-end: 0; } }

        .modes { display: grid; gap: 16px; grid-template-columns: 1fr 1fr; margin-top: 24px; }
        .mode { padding: 28px; border: 1px solid var(--rule); border-radius: 16px; background: var(--sheet); box-shadow: var(--shadow); }
        .mode svg { color: var(--brand); margin-bottom: 14px; }
        .modes + .muted { margin-top: 16px; font-size: 15px; }
        @media (max-width: 640px) { .modes { grid-template-columns: 1fr; } }

        .panel { background: var(--sheet); border: 1px solid var(--rule); border-radius: 16px; box-shadow: var(--shadow); padding: 32px; }
        .grid { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr)); }
        .card { position: relative; display: flex; flex-direction: column; gap: 4px; padding: 20px; border: 1px solid var(--rule); border-radius: 12px; background: var(--sheet); min-width: 0; }
        .card.is-recommended { border-color: var(--brand); box-shadow: 0 0 0 1px var(--brand); }
        .card-icon { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 10px; background: var(--brand-soft); color: var(--brand); margin-bottom: 8px; }
        .card h3 { font-size: 17px; }
        .meta { margin: 8px 0 16px; font-size: 13px; color: var(--ink-2); font-variant-numeric: tabular-nums; }
        .meta span { unicode-bidi: isolate; }
        .meta span + span::before { content: '·'; margin: 0 6px; color: var(--ink-3); }
        .card .btn { margin-top: auto; }
        .badge { position: absolute; inset-inline-end: 14px; top: 14px; font-size: 12px; font-weight: 600; padding: 2px 10px; border-radius: 999px; background: var(--brand-soft); color: var(--brand); }
        .badge[hidden] { display: none; }
        .verify { margin-top: 12px; font-size: 13px; color: var(--ink-3); }
        .verify summary { cursor: pointer; width: fit-content; }
        .sha { margin-top: 6px; font: 11px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; overflow-wrap: anywhere; direction: ltr; text-align: start; }
        .hint { margin-top: 16px; font-size: 13px; color: var(--ink-3); }
        .steps { display: grid; gap: 16px 32px; grid-template-columns: repeat(3, minmax(0, 1fr)); margin-top: 28px; padding-top: 24px; border-top: 1px solid var(--rule); counter-reset: step; }
        .steps li { counter-increment: step; display: flex; gap: 12px; color: var(--ink-2); font-size: 15px; }
        .steps li::before { content: counter(step); color: var(--brand); font-weight: 700; font-size: 18px; line-height: 1.4; }
        .steps-title { margin-top: 28px; font-size: 17px; }
        .steps-title + .steps { margin-top: 12px; padding-top: 0; border-top: 0; }
        @media (max-width: 760px) { .steps { grid-template-columns: 1fr; } .panel { padding: 20px; } }

        .signin { display: grid; gap: 24px 48px; grid-template-columns: minmax(0, 1fr) minmax(0, 420px); align-items: center; }
        .signin .lead { margin-bottom: 12px; }
        @media (max-width: 760px) { .signin { grid-template-columns: 1fr; } }
        label.field { display: block; font-size: 14px; font-weight: 600; }
        input[type=text] { width: 100%; min-height: 48px; margin-top: 6px; padding: 0 12px; border: 1px solid var(--ink-3); border-radius: 10px; background: var(--sheet); color: var(--ink); font: inherit; font-size: 16px; direction: ltr; }
        input[type=text]:focus { outline: 2px solid var(--brand); outline-offset: 1px; }
        input[aria-invalid="true"] { border-color: var(--danger); }
        .error { margin-top: 6px; color: var(--danger); font-size: 13px; font-weight: 500; }
        .error[hidden] { display: none; }
        form.panel .btn { margin-top: 16px; }

        .faq { max-width: 780px; margin-top: 20px; border-top: 1px solid var(--rule); }
        .faq details { border-bottom: 1px solid var(--rule); }
        .faq summary { display: flex; justify-content: space-between; gap: 16px; padding: 18px 0; font-weight: 600; cursor: pointer; list-style: none; }
        .faq summary::-webkit-details-marker { display: none; }
        .faq summary::after { content: '+'; color: var(--brand); font-size: 22px; line-height: 1; }
        .faq details[open] summary::after { content: '−'; }
        .faq p { padding-bottom: 20px; color: var(--ink-2); }
        summary:focus-visible { outline: 2px solid var(--brand); outline-offset: 3px; border-radius: 4px; }
        footer { margin-top: 88px; padding: 28px 0; border-top: 1px solid var(--rule); color: var(--ink-3); font-size: 13px; text-align: center; }
    </style>
</head>
<body>
<a class="skip" href="#main">{{ __('landing.skip') }}</a>
<header class="top">
    <div class="wrap bar">
        <a class="logo" href="{{ url('/') }}"><span class="logo-mark" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 34 34"><path d="M6 27V7l11 12L28 7v20" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/></svg></span>{{ __('landing.brand') }}</a>
        <nav aria-label="{{ __('landing.brand') }}">
            <a class="nav-optional" href="#features">{{ __('landing.nav_features') }}</a>
            <a class="nav-optional" href="#download">{{ __('landing.nav_download') }}</a>
            <a class="nav-optional" href="#questions">{{ __('landing.nav_questions') }}</a>
            @if ($webEnabled)<a href="#signin">{{ __('landing.nav_signin') }}</a>@endif
            <a href="{{ url('/?lang='.$other) }}" lang="{{ $other }}" hreflang="{{ $other }}">{{ __('landing.switch_language') }}</a>
        </nav>
    </div>
</header>

<main id="main">
    <div class="hero">
        <div class="wrap"><div class="hero-text">
            <h1>{{ __('landing.hero_title') }}</h1>
            <p>{{ __('landing.hero_text') }}</p>
            <div class="actions">
                <a class="btn btn-primary" href="#download">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3"/><path d="m7 10 5 5 5-5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/></svg>
                    {{ __('landing.hero_download') }}
                </a>
                @if ($webEnabled)
                    <a class="btn btn-ghost" href="#signin">{{ __('landing.hero_signin') }}</a>
                @endif
            </div>
        </div></div>
    </div>

    <div class="wrap stage">
        <figure class="preview" role="img" aria-label="{{ __('landing.preview_label') }}">
            <div class="pv-body" aria-hidden="true">
                <div class="pv-card">
                    <div class="pv-head">
                        <div><div class="pv-title">{{ __('landing.preview_today') }}</div><div class="pv-sub">{{ __('landing.preview_sub') }}</div></div>
                        <span class="pv-tag">{{ __('landing.preview_sample') }}</span>
                    </div>
                    <div class="pv-btns"><span class="pv-btn main">{{ __('landing.preview_new') }}</span><span class="pv-btn">{{ __('landing.preview_sale') }}</span><span class="pv-btn">{{ __('landing.preview_collect') }}</span></div>
                </div>
                <div class="pv-stats">
                    <div class="pv-card pv-stat"><span>{{ __('landing.preview_visits') }}</span><b>3</b></div>
                    <div class="pv-card pv-stat"><span>{{ __('landing.preview_due') }}</span><b>8</b></div>
                    <div class="pv-card pv-stat late"><span>{{ __('landing.preview_overdue') }}</span><b>2</b></div>
                    <div class="pv-card pv-stat low"><span>{{ __('landing.preview_stock') }}</span><b>2</b></div>
                </div>
                <div class="pv-cols">
                    <div class="pv-card">
                        <strong>{{ __('landing.preview_appointments') }}</strong>
                        <div class="pv-row"><span class="pv-time">09:30</span><div>{{ __('landing.preview_c1') }}<small>{{ __('landing.preview_t1') }}</small></div><span class="pv-tag">{{ __('landing.preview_scheduled') }}</span></div>
                        <div class="pv-row"><span class="pv-time">12:00</span><div>{{ __('landing.preview_c2') }}<small>{{ __('landing.preview_t2') }}</small></div><span class="pv-tag ok">{{ __('landing.preview_progress') }}</span></div>
                    </div>
                    <div class="pv-card pv-extra">
                        <strong>{{ __('landing.preview_next') }}</strong>
                        <div class="pv-row"><div>{{ __('landing.preview_install') }}</div><span class="pv-tag">4</span></div>
                        <div class="pv-row"><div>{{ __('landing.preview_c3') }}<small>{{ __('landing.preview_r3') }}</small></div><span class="pv-btn">{{ __('landing.preview_schedule') }}</span></div>
                    </div>
                </div>
            </div>
        </figure>
    </div>

    <section class="block" aria-labelledby="flow-title">
        <div class="wrap">
            <h2 id="flow-title">{{ __('landing.flow_title') }}</h2>
            <p class="lead">{{ __('landing.flow_text') }}</p>
            <ol class="flow">
                @foreach (range(1, 5) as $n)
                    <li><span class="flow-n" aria-hidden="true">{{ $n }}</span><h3>{{ __('landing.flow_'.$n) }}</h3><p>{{ __('landing.flow_'.$n.'_text') }}</p></li>
                @endforeach
            </ol>
        </div>
    </section>

    <section class="block" id="features" aria-labelledby="features-title">
        <div class="wrap">
            <h2 id="features-title">{{ __('landing.features_title') }}</h2>
            <p class="lead">{{ __('landing.features_text') }}</p>
            <div class="features">
                @foreach ($features as $feature)
                    <div class="feature"><h3>{{ __('landing.f_'.$feature) }}</h3><p>{{ __('landing.f_'.$feature.'_text') }}</p></div>
                @endforeach
            </div>
        </div>
    </section>

    <section class="block" aria-labelledby="modes-title">
        <div class="wrap">
            <h2 id="modes-title">{{ __('landing.modes_title') }}</h2>
            <div class="modes">
                <div class="mode">
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20"/></svg>
                    <h3>{{ __('landing.mode_online') }}</h3><p>{{ __('landing.mode_online_text') }}</p>
                </div>
                <div class="mode">
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg>
                    <h3>{{ __('landing.mode_local') }}</h3><p>{{ __('landing.mode_local_text') }}</p>
                </div>
            </div>
            <p class="muted">{{ __('landing.mode_move') }}</p>
        </div>
    </section>

    <section class="block" id="download" aria-labelledby="download-title">
        <div class="wrap">
            <div class="panel">
                <h2 id="download-title">{{ __('landing.downloads_title') }}</h2>
                <p class="lead">{{ __('landing.downloads_text') }}</p>
                <div class="grid">
                    @foreach ($cards as $platform => $icon)
                        @php($release = $releases[$platform] ?? null)
                        <article class="card" data-platform="{{ $platform }}">
                            <span class="badge" hidden>{{ __('landing.recommended') }}</span>
                            <span class="card-icon" aria-hidden="true">
                                @if ($icon === 'monitor')
                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg>
                                @else
                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 5a2 2 0 0 1 2 2v8.5H4V7a2 2 0 0 1 2-2z"/><path d="M2 19h20"/><path d="M4 15.5 2 19"/><path d="m20 15.5 2 3.5"/></svg>
                                @endif
                            </span>
                            <h3>{{ __('landing.platform_'.$platform) }}</h3>
                            <p class="muted">{{ __('landing.platform_'.$platform.'_detail') }}</p>
                            @if ($release)
                                <p class="meta" dir="ltr" style="text-align:start">
                                    <span>{{ __('landing.version', ['version' => $release->version]) }}</span><span>{{ \App\Control\Models\DesktopRelease::formatBytes($release->size) }}</span>@if ($release->published_at)<span>{{ $release->published_at->timezone('Africa/Cairo')->format('Y-m-d') }}</span>@endif
                                </p>
                                <a class="btn btn-solid" href="{{ url('/download/'.$platform) }}" download>
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3"/><path d="m7 10 5 5 5-5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/></svg>
                                    {{ __('landing.download') }}
                                </a>
                                @if ($release->sha256)
                                    <details class="verify"><summary>{{ __('landing.checksum_show') }}</summary><p class="sha">{{ __('landing.checksum') }}: {{ $release->sha256 }}</p></details>
                                @endif
                            @else
                                <p class="meta">&nbsp;</p>
                                <span class="btn btn-solid" aria-disabled="true">{{ __('landing.not_available') }}</span>
                            @endif
                        </article>
                    @endforeach
                </div>
                <p class="hint">{{ __('landing.mac_hint') }}</p>
                <h3 class="steps-title">{{ __('landing.install_title') }}</h3>
                <ol class="steps">
                    @foreach (range(1, 3) as $n)<li>{{ __('landing.install_'.$n) }}</li>@endforeach
                </ol>
            </div>
        </div>
    </section>

    <section class="block" id="signin" aria-labelledby="signin-title">
        <div class="wrap signin">
            <div>
                <h2 id="signin-title">{{ __('landing.signin_title') }}</h2>
                <p class="lead">{{ $webEnabled ? __('landing.signin_text') : __('landing.signin_disabled') }}</p>
                @if ($webEnabled)<p class="muted">{{ __('landing.signin_local') }}</p>@endif
            </div>
            @if ($webEnabled)
                <form class="panel" id="company-form" action="{{ url('/open') }}" method="get" novalidate>
                    <label class="field" for="company">{{ __('landing.signin_label') }}</label>
                    <input type="text" id="company" name="company" autocomplete="off" spellcheck="false" autocapitalize="off"
                           placeholder="{{ __('landing.signin_placeholder') }}" aria-describedby="company-error" @if ($error) aria-invalid="true" @endif>
                    <p class="error" id="company-error" role="alert" @unless ($error) hidden @endunless>{{ __('landing.signin_error') }}</p>
                    <button class="btn btn-solid" type="submit">{{ __('landing.signin_button') }}</button>
                </form>
            @endif
        </div>
    </section>

    <section class="block" id="questions" aria-labelledby="faq-title">
        <div class="wrap">
            <h2 id="faq-title">{{ __('landing.faq_title') }}</h2>
            <div class="faq">
                @foreach (range(1, 4) as $n)
                    <details><summary>{{ __('landing.faq_'.$n) }}</summary><p>{{ __('landing.faq_'.$n.'_text') }}</p></details>
                @endforeach
            </div>
        </div>
    </section>
</main>

<footer>
    <div class="wrap">{{ __('landing.footer', ['year' => now()->year]) }}</div>
</footer>

<script>
(() => {
    // Highlight the installer that matches this computer (best effort; Apple Silicon vs Intel cannot always be told apart).
    const ua = navigator.userAgent || '';
    let platform = null;
    if (/Windows/i.test(ua)) platform = 'windows';
    else if (/Macintosh|Mac OS X/i.test(ua) && !/iPhone|iPad/i.test(ua)) {
        platform = 'mac_arm64';
        try {
            const gl = document.createElement('canvas').getContext('webgl');
            const info = gl && gl.getExtension('WEBGL_debug_renderer_info');
            const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
            if (/Intel|AMD|Radeon/i.test(renderer)) platform = 'mac_x64';
        } catch (_) {}
    }
    const card = platform && document.querySelector('.card[data-platform="' + platform + '"]');
    if (card) { card.classList.add('is-recommended'); card.querySelector('.badge').hidden = false; }

    // Same rules as the browser app: a company code, /app/<code> or a full company link.
    const form = document.getElementById('company-form');
    if (!form) return;
    const input = document.getElementById('company'), error = document.getElementById('company-error');
    const parse = (raw) => {
        let value = raw.trim();
        if (!value) return null;
        if (/^https?:\/\//i.test(value)) { try { value = new URL(value).pathname; } catch (_) { return null; } }
        const match = value.match(/^\/?app\/([a-z0-9_]{2,40})(?:\/|$)/i);
        if (match) value = match[1];
        value = value.toLowerCase();
        return /^[a-z0-9_]{2,40}$/.test(value) ? value : null;
    };
    input.addEventListener('input', () => { error.hidden = true; input.removeAttribute('aria-invalid'); });
    form.addEventListener('submit', (event) => {
        event.preventDefault();
        const slug = parse(input.value);
        if (!slug) { error.hidden = false; input.setAttribute('aria-invalid', 'true'); input.focus(); return; }
        location.assign('/app/' + slug);
    });
})();
</script>
</body>
</html>
