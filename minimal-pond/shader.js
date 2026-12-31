// Window shader source and its live uniform block for Minimal Pond.
// The full shader is close to the most the graphics driver can compile: one more loop, or a little more work inside the loop
// of 32 probes, and it fails with "Not enough memory" and the stand-in stays for good. After any change, wait for
// "window shader ready" in the app, one window at a time: the tests cannot see it.
// The uniform layout is documented at the top of WGSL and mirrored by uniformValues().

const Prefs = require("./prefs");

// Uniform floats read by the WGSL through rune_param(index):
//   0 enabled, 1 deep strength, 2 chat/panel strength, 3 composer strength,
//   4 blur radius (logical pt, from the Frosted slider: see Prefs.blurOf), 5 dim (0..1), 6 small wallpaper copy bound to t_tex1,
//   7 width of the open right panel (logical pt, 0 = closed), 11 right panel strength
//   (1, 2, 3 and 11 are already scaled down while Settings or a dialog is open: see reduce)
//   36 logo enabled (0/1), 37..39 logo colour as straight sRGB 0..1, 40 logo opacity (0..1),
//   41 how much wallpaper shows through the logo (0..1)
//   42..44 text colour (straight sRGB), 45 text opacity, 46 wallpaper through the text,
//   47 text above the logo shown (0/1)   48 wallpaper preview on screen (0/1)
//   49 blur behind glass cards on the page (logical pt; the general blur wins when higher)
//   50 Home or the new-session screen is showing (0/1): the pages Signal animates
//   54 Signal hands its light over (0/1): its dots come in the key colour, its cards in mp_card_fill
//   55 light kind (Signal's own numbers, 0 none)   56 light amount   57 light clock
//   58 mist clock   59 mist amount   60 ink of the mist and the dots (packed 0xRRGGBB)
//   15, 19, 23, 27 the part of the page the light keeps to (its own numbers, 0 all of it)
//   31..35 the light's palette (packed 0xRRGGBB)   61 the light's picture is bound to t_tex2, a tiny copy to t_tex3 (0/1)
//   51 a new-session screen has just opened and the host may be fading it in (0/1)
//   52 a web page is showing in the right panel (0/1), 53 wallpaper through web pages (0..1)
//   63 how much the composer's glass adapts to the wallpaper behind it (0..1): see mp_adapt
//   8..30  six background tokens as straight sRGB triples, 4 floats apart:
//          deep, base, layer-01, layer-02, layer-03, layer-04 (Prefs.TOKEN_KEYS order).
const UNIFORM_FLOATS = 64;

// The user's amount for the light Signal hands over, 0..1.
function lightAmount(prefs) {
	return Prefs.clamp(Prefs.toNumber(prefs.light) ?? 60, 0, 100) / 100;
}

// reduce: 0..1, how much the wallpaper fades right now (Settings or a dialog open, from prefs).
function uniformValues(prefs, active, small, sideWidth, reduce, logoHere, preview, animated, entering, page, light, asking, dock) {
	const out = [];
	for (let i = 0; i < UNIFORM_FLOATS; i += 1) {
		out.push(0);
	}
	out[0] = active === true ? 1 : 0;
	out[1] = Prefs.clamp(Prefs.toNumber(prefs.sidebar) ?? 0, 0, 100) / 100;
	out[2] = Prefs.clamp(Prefs.toNumber(prefs.chat) ?? 0, 0, 100) / 100;
	out[3] = Prefs.clamp(Prefs.toNumber(prefs.composer) ?? 0, 0, 100) / 100;
	out[4] = Prefs.blurOf(prefs);
	out[5] = Prefs.clamp(Prefs.toNumber(prefs.dim) ?? 0, 0, 100) / 100;
	out[6] = small === true ? 1 : 0;
	out[7] = Math.max(0, Prefs.toNumber(sideWidth) ?? 0);
	out[11] = Prefs.clamp(Prefs.toNumber(prefs.side) ?? out[2] * 100, 0, 100) / 100;
	if (light !== null && light !== undefined) {
		out[54] = 1;
		out[55] = light.kind;
		out[56] = light.amount;
		out[57] = light.time;
		out[58] = light.mistTime;
		out[59] = light.mist;
		out[60] = light.ink;
		out[61] = light.art === true ? 1 : 0;
		for (let i = 0; i < 4 && light.area; i += 1) {
			out[15 + i * 4] = light.area[i];
		}
		for (let i = 0; i < 5; i += 1) {
			out[31 + i] = light.palette[i] ?? 0;
		}
	}
	const logo = Prefs.resolve(prefs);
	// Only on the new-session screen: elsewhere (Signal's aurora edges, borders) the same two
	// greys can show up and would be recoloured.
	out[36] = logo.logoOn === true && logoHere !== false ? 1 : 0;
	const logoRgb = Prefs.hexToRgb(logo.logoColor);
	out[37] = logoRgb[0];
	out[38] = logoRgb[1];
	out[39] = logoRgb[2];
	out[40] = logo.logoOpacity / 100;
	out[41] = logo.logoWall / 100;
	// The text above the logo (drawn in the key colour while the effect runs: see mp_text_key).
	const textRgb = Prefs.hexToRgb(logo.logoTextColor);
	out[42] = textRgb[0];
	out[43] = textRgb[1];
	out[44] = textRgb[2];
	out[45] = logo.logoTextOpacity / 100;
	out[46] = logo.logoTextWall / 100;
	out[47] = logoHere !== false && logo.logoText.trim() !== "" ? 1 : 0;
	out[48] = preview === true ? 1 : 0;
	out[50] = animated === true ? 1 : 0;
	out[51] = entering === true ? 1 : 0;
	out[52] = page === true ? 1 : 0;
	out[53] = logo.pages / 100;
	// While nothing waits for an answer the same number holds how high the composer reaches over a full-screen panel.
	out[62] = asking === true ? 1 : -Math.max(0, Prefs.toNumber(dock) ?? 0);
	out[63] = logo.adapt / 100;
	out[49] = Prefs.CARD_BLUR;
	const keepK = 1 - Prefs.clamp(Prefs.toNumber(reduce) ?? 0, 0, 1);
	out[1] *= keepK;
	out[2] *= keepK;
	out[3] *= keepK;
	out[11] *= keepK;
	out[53] *= keepK;
	for (let i = 0; i < Prefs.TOKEN_KEYS.length; i += 1) {
		const rgb = Prefs.hexToRgb(Prefs.TOKEN_COLORS[Prefs.TOKEN_KEYS[i]]);
		const at = 8 + i * 4;
		out[at] = rgb[0];
		out[at + 1] = rgb[1];
		out[at + 2] = rgb[2];
	}
	return out;
}

const SOURCE = `
// Minimal Pond window shader (WGSL fragment shader for Shaders.SetWindowShader("window")).
//
// Rune appends this source to its prelude, which provides: RuneShaderIn (in.uv), u_rune
// (pixel_size, scale, ...), rune_sample_srgb(uv), rune_from_srgb(c), rune_param(i) and
// rune_tex0_srgb(uv).
//
// Uniform floats (rune_param index):
//   0 enabled   1 deep strength   2 chat/panel strength   3 composer strength
//   4 blur radius (logical pt, 0..40)   5 dim (0..1)   6 small copy bound to t_tex1
//   7 open right panel width (logical pt)   11 right panel strength
//   31..35 and 54..60 the light Signal hands over (see mp_light and mp_key_part)
//   36 logo enabled (0/1)   37..39 logo colour (straight sRGB)   40 logo opacity (0..1)
//   41 wallpaper showing through the logo (0..1)
//   42..44 text colour   45 text opacity   46 wallpaper through text   47 text shown (0/1)
//   48 wallpaper preview on screen (0/1)   49 blur behind cards (logical pt, 0..40)
//   50 Home or new-session screen showing (0/1)   51 new-session screen fading in (0/1)
//   52 web page showing in the right panel (0/1)   53 wallpaper through web pages (0..1)
//   62 1 = the session on screen waits for an answer: its card stands above the composer. 0 or less: how far the
//      composer's top is from the window's foot, in points and negative (see mp_dock)
//   63 how much the composer's glass adapts to the wallpaper behind it (0..1)
//   8..30 six background tokens as straight sRGB triples:
//     8..10  background-bg-deep       (sidebar, title bar, window ground / gaps)
//    12..14  background-bg-base       (chat frame, side panel, cards, settings)
//    16..18  background-bg-layer-01   (composer in dark mode)
//    20..22  background-bg-layer-02   (raised cards, user bubble)
//    24..26  background-bg-layer-03
//    28..30  background-bg-layer-04
//
// Every pixel of the composited window (rune_sample_srgb, 1:1 at texel centres so text
// stays crisp) is classified as one of three surfaces, or as content drawn on top of one
// (text, icons, hover tints). Pictures and other solid content stay opaque. Content keeps its own colour; the
// wallpaper (t_tex0, cover fit) is added with a screen blend: sharp on the deep ground,
// blurred and dimmed under panels and the composer. Screen blending keeps light text and
// icons readable because the wallpaper only adds (1 - content) * wallpaper * strength.
// The host leaves the window element unfilled when the theme's ground token is opaque (the
// deep colour then comes from the window root behind it), so the shader layer is transparent
// in the gaps: every sample is composited over the deep token by its alpha, which makes
// unfilled areas count as the deep ground. When the host does bake the ground in, alpha is 1
// and nothing changes.

// Host fills are exact 8-bit colours, so lit tokens match exactly: a photo almost never does.
fn mp_same(c: vec3<f32>, t: vec3<f32>, eps: f32) -> bool {
    let d = abs(c - t);
    return max(d.r, max(d.g, d.b)) < eps;
}

fn mp_near(c: vec3<f32>, t: vec3<f32>) -> bool { return mp_same(c, t, 0.0025); }
fn mp_dimmed(c: vec3<f32>, t: vec3<f32>) -> bool { return mp_same(c, t, 0.0045); }

fn mp_deep() -> vec3<f32> { return vec3<f32>(rune_param(8u), rune_param(9u), rune_param(10u)); }
fn mp_base() -> vec3<f32> { return vec3<f32>(rune_param(12u), rune_param(13u), rune_param(14u)); }
fn mp_layer1() -> vec3<f32> { return vec3<f32>(rune_param(16u), rune_param(17u), rune_param(18u)); }
fn mp_layer2() -> vec3<f32> { return vec3<f32>(rune_param(20u), rune_param(21u), rune_param(22u)); }
fn mp_layer3() -> vec3<f32> { return vec3<f32>(rune_param(24u), rune_param(25u), rune_param(26u)); }
fn mp_layer4() -> vec3<f32> { return vec3<f32>(rune_param(28u), rune_param(29u), rune_param(30u)); }

// How much an open dialog's scrim darkens the window (0 = no scrim). The window corner is bare
// ground: unfilled its alpha is the scrim's own, filled its colour says how dark the ground got.
fn mp_scrim(lo: vec2<f32>) -> f32 {
    let s = rune_sample_srgb(lo * 5.0);
    let deep = mp_deep();
    let lum = dot(mp_over_deep(s), vec3<f32>(1.0, 1.0, 1.0));
    let a = 1.0 - lum / max(dot(deep, vec3<f32>(1.0, 1.0, 1.0)), 0.001);
    return select(0.0, clamp(a, 0.0, 0.95), a > 0.12);
}

// Vote for one pixel colour: x = deep (sidebar / title bar / gaps), y = chat & panels
// (also raised cards, layers 02-04), z = composer (layer 01), w = lit (not under the scrim).
// Zero for everything else. Under a scrim (keep < 1) the darkened tokens are matched too, and
// the plain deep token is not: the darkened chat colour lands on it. Darkened layers 02-04 are
// left to their neighbours, because hovered rows of the dialog share those colours.
fn mp_vote(c: vec3<f32>, keep: f32) -> vec4<f32> {
    if (keep < 0.999) {
        if (mp_dimmed(c, mp_deep() * keep)) { return vec4<f32>(1.0, 0.0, 0.0, 0.0); }
        if (mp_dimmed(c, mp_base() * keep)) { return vec4<f32>(0.0, 1.0, 0.0, 0.0); }
        if (mp_dimmed(c, mp_layer1() * keep)) { return vec4<f32>(0.0, 0.0, 1.0, 0.0); }
        if (mp_near(c, mp_card_fill() * keep)) { return vec4<f32>(0.0, 1.0, 0.0, 0.0); }
    } else if (mp_near(c, mp_deep())) {
        return vec4<f32>(1.0, 0.0, 0.0, 1.0);
    }
    if (mp_near(c, mp_base())) { return vec4<f32>(0.0, 1.0, 0.0, 1.0); }
    if (mp_near(c, mp_layer1())) { return vec4<f32>(0.0, 0.0, 1.0, 1.0); }
    if (mp_near(c, mp_layer2())) { return vec4<f32>(0.0, 1.0, 0.0, 1.0); }
    if (mp_near(c, mp_layer3())) { return vec4<f32>(0.0, 1.0, 0.0, 1.0); }
    if (mp_near(c, mp_layer4()) || mp_near(c, mp_card_fill())) { return vec4<f32>(0.0, 1.0, 0.0, 1.0); }
    return vec4<f32>(0.0, 0.0, 0.0, 0.0);
}

// How dark a drop shadow makes this pixel: c is token t scaled by s (a popover's or menu's
// soft shadow over a surface). Returns s for the best-matching surface token, or 1.0.
fn mp_shadow_of(c: vec3<f32>, t: vec3<f32>) -> f32 {
    let s = dot(c, t) / max(dot(t, t), 0.000001);
    if (s < 0.15 || s > 0.995) { return 1.0; }
    if (length(c - t * s) > 0.006) { return 1.0; }
    return s;
}
fn mp_shadow(c: vec3<f32>) -> f32 {
    return min(min(mp_shadow_of(c, mp_deep()), mp_shadow_of(c, mp_base())), min(mp_shadow_of(c, mp_layer1()), mp_shadow_of(c, mp_layer2())));
}

// A white hover / selected tint over one token: every channel is lifted by the same amount.
fn mp_lift(c: vec3<f32>, t: vec3<f32>) -> bool {
    let d = c - t;
    let hi = max(d.r, max(d.g, d.b));
    let lo = min(d.r, min(d.g, d.b));
    return lo > 0.010 && hi < 0.22 && hi - lo < 0.0050;
}

// The fill of Signal's cards while this shader paints: a colour of their own, no theme token and
// never blended (Signal draws them opaque), so a card is known exactly, without looking for edges.
fn mp_card_fill() -> vec3<f32> { return vec3<f32>(0.1176471, 0.1254902, 0.1450980); }

// A raised token laid on the page with some transparency (search boxes): on the straight line from
// the page's colour to layer 02.
fn mp_sheer(c: vec3<f32>, keep: f32) -> bool {
    let b = mp_base() * keep;
    let d = mp_layer2() * keep - b;
    let t = dot(c - b, d) / max(dot(d, d), 0.000001);
    return t > 0.2 && t < 1.0 && mp_same(c, b + d * t, 0.0035);
}

fn mp_tint(c: vec3<f32>, keep: f32) -> f32 {
    if (mp_sheer(c, 1.0) || (keep < 0.999 && mp_sheer(c, keep))) { return 1.0; }
    if (mp_lift(c, mp_deep()) || mp_lift(c, mp_base()) || mp_lift(c, mp_layer1()) || mp_lift(c, mp_layer2()) || mp_lift(c, mp_layer3()) || mp_lift(c, mp_layer4())) { return 1.0; }
    if (keep < 0.999 && (mp_lift(c, mp_deep() * keep) || mp_lift(c, mp_base() * keep) || mp_lift(c, mp_layer1() * keep) || mp_lift(c, mp_layer2() * keep))) { return 1.0; }
    return 0.0;
}

// The new-session logo is drawn as flat blocks: sRGB (32,33,37) for the letters and (19,21,25)
// for the inner counters. Both are neutral lifts of bg-base, so without a size check they look
// like hover tints. A whole block of them (rings 0 and 1) is the logo.
fn mp_logo_letters() -> vec3<f32> { return vec3<f32>(0.1254902, 0.1294118, 0.1450980); }
fn mp_logo_counters() -> vec3<f32> { return vec3<f32>(0.0745098, 0.0823529, 0.0980392); }
// Seams between the logo's blocks are blends of the letter grey, the counter grey and the base:
// all of them lie on the straight line from base to the letter grey.
fn mp_logo_line(c: vec3<f32>) -> bool {
    let base = mp_base();
    let d = mp_logo_letters() - base;
    let t = dot(c - base, d) / max(dot(d, d), 0.000001);
    let off = c - (base + d * t);
    return t > 0.08 && t < 1.05 && max(abs(off.r), max(abs(off.g), abs(off.b))) < 0.004;
}
fn mp_logo_colour(c: vec3<f32>) -> bool {
    return mp_same(c, mp_logo_letters(), 0.003) || mp_same(c, mp_logo_counters(), 0.003);
}

// The text above the logo is drawn by the plugin in this key colour while the effect runs, so the
// shader can find it (and its anti-aliased edges) and paint it with the user's colour, opacity and
// wallpaper. Magenta with green below bg-base: glows and veils only ever add light, so nothing else
// on the page gets darker in green while brighter in red and blue.
fn mp_text_key() -> vec3<f32> { return vec3<f32>(1.0, 0.0, 0.99607843); }
// How much of the key colour a pixel holds over bg-base (0 when it is not on that blend).
fn mp_text_cov(c: vec3<f32>) -> f32 {
    let base = mp_base();
    let key = mp_text_key();
    let a = clamp(((c.r - base.r) + (c.b - base.b)) / ((key.r - base.r) + (key.b - base.b)), 0.0, 1.0);
    if (a < 0.03) { return 0.0; }
    let expect = base + (key - base) * a;
    if (abs(c.r - expect.r) > 0.06 || abs(c.b - expect.b) > 0.06 || c.g > base.g + 0.004) { return 0.0; }
    return a;
}

// The wallpaper preview in the plugin's own menus sits between two thin strips of these colours
// (ui.js, PREVIEW_MARKS). Everything between them is a photo, however dark: walk left on this row
// to the first strip, and check it runs up or down so that a photo pixel cannot pass for one.
fn mp_mark_left() -> vec3<f32> { return vec3<f32>(0.0941176, 0.1058824, 0.1333333); }
fn mp_mark_right() -> vec3<f32> { return vec3<f32>(0.0941176, 0.1098039, 0.1294118); }
fn mp_mark_at(uv: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>, mark: vec3<f32>) -> bool {
    return mp_same(mp_over_deep(rune_sample_srgb(clamp(uv, lo, hi))), mark, 0.0018);
}
fn mp_in_preview(uv: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>, uvPt: vec2<f32>) -> bool {
    // Steps of 1.5 pt: at a scale of 1.25 only two pixels of a strip may be its exact colour, and 2 pt jump over them.
    for (var i: i32 = 0; i < 640; i = i + 1) {
        let at = vec2<f32>(uv.x - f32(i) * 1.5 * uvPt.x, uv.y);
        if (at.x < lo.x) { return false; }
        let c = mp_over_deep(rune_sample_srgb(clamp(at, lo, hi)));
        let left = mp_same(c, mp_mark_left(), 0.0018);
        if (!left && !mp_same(c, mp_mark_right(), 0.0018)) { continue; }
        let mark = select(mp_mark_right(), mp_mark_left(), left);
        let a = vec2<f32>(0.0, 4.0 * uvPt.y);
        let b = vec2<f32>(0.0, 9.0 * uvPt.y);
        if ((mp_mark_at(at + a, lo, hi, mark) && mp_mark_at(at + b, lo, hi, mark)) || (mp_mark_at(at - a, lo, hi, mark) && mp_mark_at(at - b, lo, hi, mark))) { return left || i == 0; }
    }
    return false;
}

// The plugin's own panel hides what is behind it. It is filled with one colour and ends in a strip
// of another, 12 pt wide (ui.js, PANEL_MARKS), so a walk left in steps of 10 pt cannot miss either.
// The strip must not be a colour OpenCode draws: #191b22 was, by chance, its search box on Home.
fn mp_in_panel(uv: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>, uvPt: vec2<f32>) -> bool {
    let fill = vec3<f32>(0.0941176, 0.1058824, 0.1294118);
    let edge = vec3<f32>(0.0980392, 0.1058824, 0.1254902);
    let a = vec2<f32>(0.0, 4.0 * uvPt.y);
    let b = vec2<f32>(0.0, 9.0 * uvPt.y);
    let step = vec2<f32>(0.0, 14.0 * uvPt.y);
    var row = uv.y;
    var again = false;
    for (var i: i32 = 0; i < 37; i = i + 1) {
        let at = vec2<f32>(uv.x - f32(i) * 10.0 * uvPt.x, row);
        if (at.x < lo.x) { return false; }
        let c = mp_over_deep(rune_sample_srgb(clamp(at, lo, hi)));
        let left = mp_same(c, fill, 0.0018);
        if (!left && !mp_same(c, edge, 0.0018)) { continue; }
        let mark = select(edge, fill, left);
        let down = mp_mark_at(at + a, lo, hi, mark) && mp_mark_at(at + b, lo, hi, mark);
        let up = mp_mark_at(at - a, lo, hi, mark) && mp_mark_at(at - b, lo, hi, mark);
        if (down || up) {
            if (again) { return left; }
            if (left && i > 0) {
                // Near a rounded corner the 12 pt strip is cut away: walk again 14 pt inside the panel.
                // A button may cover the fill 14 pt away, so the marks just found decide then.
                let below = mp_mark_at(at + step, lo, hi, fill);
                let above = mp_mark_at(at - step, lo, hi, fill);
                if ((below && above) || (down && up)) { return true; }
                row = select(uv.y - step.y, uv.y + step.y, below || (!above && down));
                again = true;
                i = -1;
                continue;
            }
            return left || i == 0;
        }
    }
    return false;
}

fn mp_weight(v: vec4<f32>, cls: i32) -> f32 {
    if (cls == 0) { return v.x; }
    if (cls == 1) { return v.y; }
    if (cls == 2) { return v.z; }
    return 0.0;
}

fn mp_pick(v: vec4<f32>) -> i32 {
    if (v.x + v.y + v.z <= 0.0001) { return -1; }
    if (v.x >= v.y && v.x >= v.z) { return 0; }
    if (v.y >= v.z) { return 1; }
    return 2;
}

// The raised surface wins: a one-pixel border always belongs to the pill or card it outlines.
fn mp_raised(v: vec4<f32>) -> i32 {
    if (v.z >= 2.0) { return 2; }
    if (v.y >= 2.0) { return 1; }
    if (v.x >= 2.0) { return 0; }
    return -1;
}

// Signal's moving dots and lines arrive in a key colour (pure green) instead of their own ink, laid
// over the bare page with their own transparency, like an actor before a green screen. Page, cards
// and text are greys, for which green sits midway between red and blue, so how much key a pixel
// holds is one exact subtraction, at any strength and under any letter: no threshold, no edge.
// Real greens (status dots, icons) lean to red or blue and are left alone.
var<private> mp_keep: f32 = 1.0; // what an open dialog's scrim leaves of the window's light
fn mp_key_axis() -> vec3<f32> { return (vec3<f32>(0.0, 1.0, 0.0) - mp_base()) * mp_keep; }
fn mp_key_part(c: vec3<f32>) -> f32 {
    if (rune_param(54u) < 0.5) { return 0.0; }
    let d = c - mp_base() * mp_keep;
    let e = d.g - 0.5 * (d.r + d.b);
    if (e < 0.001) { return 0.0; }
    let key = mp_key_axis();
    let a = min(e / (key.g - 0.5 * (key.r + key.b)), 1.0);
    let lean = abs(d.r - d.b - a * (key.r - key.b));
    return a * (1.0 - smoothstep(0.018, 0.036, lean));
}

// Colour of one window-layer sample, composited over the deep ground by its alpha (unfilled
// pixels of the layer are transparent and belong to the ground).
fn mp_flat(s: vec4<f32>) -> vec3<f32> {
    return s.rgb * s.a + mp_deep() * (1.0 - s.a);
}
// The same without Signal's dots: every probe reads the still page underneath.
fn mp_over_deep(s: vec4<f32>) -> vec3<f32> {
    let c = mp_flat(s);
    return c - mp_key_axis() * mp_key_part(c);
}

fn mp_unpack(v: f32) -> vec3<f32> {
    let r = floor(v / 65536.0);
    let g = floor((v - r * 65536.0) / 256.0);
    return vec3<f32>(r, g, v - r * 65536.0 - g * 256.0) / 255.0;
}

// A light that another plugin (Signal) draws behind the page: colour already times its strength, to be
// screened on. The function mp_light(uv) is that plugin's own (see build); Pond only calls it.
// mp_cover: how much of the wallpaper the light hides at this point, 0..1 (it says so).
var<private> mp_cover: f32 = 0.0;
// How blurred the light is to be at this point, in points: the Cards slider, behind a card only.
var<private> mp_haze: f32 = 0.0;
// LIGHT

struct MpRing {
    votes: vec4<f32>, // mp_vote summed over the probes
    tint: f32,        // probes on a hover / selected tint
    flat_: f32,       // probes with the same colour as the centre
    hue: f32,         // probes on something clearly coloured
    high: f32,        // probes on a hovered row of an open dialog
    pic: f32,         // probes on clearly lit picture content (no token, no tint)
    logo: f32,        // probes on the big blocky logo colours
    logoG: f32,       // summed green of the probes on a logo colour
    logoBay: f32,     // probes on a logo colour, the bare page base or the text key
    card: f32,        // probes on the fill of a Signal card
    bare: f32,        // probes on the bare page base
    textk: f32,       // the strongest text-key coverage among the probes
    smoke: f32,       // probes on a smoked-glass card (see mp_smoke_fill)
}

// Four rings of eight probes (one device pixel, then 3.5, 9 and 20 pt). One loop with one probe
// body: the GPU driver takes far longer to compile the same work written out ring by ring.
fn mp_count(v: vec4<f32>) -> f32 { return v.x + v.y + v.z; }

// Wallpaper at uv (straight sRGB from the fitted t_tex0, "fill" = cover). Clamped to
// [lo, hi] so the sample always lands inside the texture rectangle; alpha multiplies
// the colour so transparent PNG areas show the theme tint instead of garbage.
fn mp_wall(uv: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>) -> vec3<f32> {
    let s = rune_tex0_srgb(clamp(uv, lo, hi));
    return s.rgb * s.a;
}

// The small copy of the wallpaper (t_tex1). Already averaged down, so taps that sit far apart
// melt into each other instead of showing as repeated copies of the photo.
fn mp_small(uv: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>) -> vec3<f32> {
    let s = rune_tex1_srgb(clamp(uv, lo, hi));
    return s.rgb * s.a;
}

// Gaussian-weighted taps on a golden-angle spiral out to two sigma: 36 over the wallpaper itself (small
// radii), 16 over the small copy (large radii), which is already averaged and needs no more. soft mixes them.
fn mp_wall_blur(uv: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>, sg: vec2<f32>, soft: f32) -> vec3<f32> {
    let few = select(0, 16, soft > 0.001);
    let all = few + select(0, 36, soft < 0.999);
    var acc = vec3<f32>(0.0, 0.0, 0.0);
    var part = vec3<f32>(0.0, 0.0, 0.0);
    var sum = 0.0;
    for (var i: i32 = 0; i < all; i = i + 1) {
        let small = i < few;
        let j = f32(select(i - few, i, small));
        let r = 2.0 * sqrt((j + 0.5) / select(36.0, 16.0, small));
        let a = j * 2.39996323;
        let w = exp(-0.5 * r * r);
        let at = uv + vec2<f32>(cos(a), sin(a)) * r * sg;
        if (small) { part += w * mp_small(at, lo, hi); } else { part += w * mp_wall(at, lo, hi); }
        sum += w;
        if (i + 1 == few || i + 1 == all) {
            acc += part / sum * select(1.0 - soft, soft, small);
            part = vec3<f32>(0.0, 0.0, 0.0);
            sum = 0.0;
        }
    }
    return acc;
}

fn mp_grain(p: vec2<f32>) -> f32 {
    return fract(sin(dot(p, vec2<f32>(12.9898, 78.233))) * 43758.5453) - 0.5;
}

// How frosted a surface is for its blur radius: grows over the whole slider, never quite full.
fn mp_matte(blurPt: f32) -> f32 { return 1.0 - exp(-max(blurPt, 0.0) / 14.0); }

// The wallpaper as frosted glass lets it through: richer colour, softer highlights so text stays
// readable over a bright photo.
fn mp_frost(wall: vec3<f32>, f: f32, dim: f32) -> vec3<f32> {
    let lum = dot(wall, vec3<f32>(0.2126, 0.7152, 0.0722));
    var c = max(mix(vec3<f32>(lum, lum, lum), wall, 1.0 + 0.3 * f), vec3<f32>(0.0, 0.0, 0.0));
    c = c / (1.0 + 1.2 * f * lum);
    return c * (1.0 - dim);
}

// The glass itself: a milky veil, a grain just strong enough to hide banding, and a thin light rim
// where the panel ends. It belongs to the pane, not to the photo, so it follows the panel's strength
// k only by its square root (none on a solid panel) and still shows on one that lets little through.
fn mp_satin(f: f32, rim: f32, k: f32, px: vec2<f32>) -> vec3<f32> {
    let grain = 0.5 * (mp_grain(px) + mp_grain(px + vec2<f32>(61.0, 29.0)));
    let c = vec3<f32>(0.90, 0.96, 1.08) * 0.09 + vec3<f32>(1.0, 1.0, 1.0) * (rim * 0.10 + grain * 0.03);
    return c * f * sqrt(clamp(k, 0.0, 1.0));
}

// How much light the pane's edge catches, 0..1, from the eight probes 3.5 pt around: x = bare ground,
// y = the bare page. Light falls from above, so the top edge (the three probes up) gets most of it.
// Only a composer also ends at the page. Buttons and cards count for neither: they are not its edge.
fn mp_edge(c: vec3<f32>, keep: f32) -> vec2<f32> {
    let page = mp_near(c, mp_base()) || (keep < 0.999 && mp_dimmed(c, mp_base() * keep));
    return vec2<f32>(mp_vote(c, keep).x, select(0.0, 1.0, page));
}
fn mp_rim(around: vec2<f32>, above: vec2<f32>, composer: bool) -> f32 {
    let own = vec2<f32>(1.0, select(0.0, 1.0, composer));
    return clamp(dot(around, own) * 0.075 + dot(above, own) / 6.0, 0.0, 1.0);
}

// The sharp photo behind the sidebar and title bar, already times its strength: dark and middle tones
// pass as they are, bright ones level off at a luminance of 0.25, so text stays readable on any photo.
fn mp_calm(c: vec3<f32>) -> vec3<f32> {
    let lum = max(dot(c, vec3<f32>(0.2126, 0.7152, 0.0722)), 0.0);
    return c * pow(1.0 + pow(lum / 0.25, 4.0), -0.25);
}

// The composer's glass adapts to what is behind it. Over a bright part of the photo it lets less
// through and levels off at a luminance of 0.16, where the composer's grey text still reads well; over a dark
// part it lets up to twice as much through, so the glass does not turn into a flat slab. One smooth, rising
// curve of the blurred photo: no measuring around, so neighbouring pixels never disagree. wp is the photo
// before the strength k, a the user's amount; returns the photo already times k.
fn mp_adapt(wp: vec3<f32>, k: f32, a: f32) -> vec3<f32> {
    let own = max(dot(wp, vec3<f32>(0.2126, 0.7152, 0.0722)), 0.0);
    let lift = 1.0 + a * (1.0 - smoothstep(0.0, 0.32, own));
    let lum = own * lift * k;
    return wp * (lift * k * mix(1.0, pow(1.0 + pow(lum / 0.16, 4.0), -0.25), a));
}

// Smoked glass: BetterUI's cards (its palette.js, POND) paint these two exact colours, the card and
// the tiles on it, both far from every surface token. The photo shows through them faintly and
// always blurred, so tables and text stay readable whatever the photo.
fn mp_smoke_fill(c: vec3<f32>, keep: f32) -> bool {
    return mp_same(c, vec3<f32>(0.0705882, 0.0862745, 0.1215686) * keep, 0.0025) || mp_same(c, vec3<f32>(0.1098039, 0.1372549, 0.1921569) * keep, 0.0025);
}

// Inside the tray of queued messages on top of the composer? OpenCode fills it with the page's own
// colour, so only its place and its alpha tell it apart. The page is one step short of opaque
// (prefs.js, themeSpec) and shows bare on both sides of the tray; the tray is a second coat of that
// colour, fully opaque. Below it comes the composer, with nothing bare between. The conversation is
// opaque too, but from one side of the page to the other, so its rows never reach bare page.
// A question's card (uniform 62) is filled the same way, but taller, and 7 pt of bare page part it from
// the composer. Only while one is open the search takes steps too short to jump over that gap or over
// the strip beside the card: with the long ones some pixels hit them and some did not, in a brick pattern.
fn mp_solid_at(uv: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>) -> bool {
    return rune_sample_srgb(clamp(uv, lo, hi)).a > 0.998;
}
fn mp_bare_page(uv: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>) -> bool {
    let s = rune_sample_srgb(clamp(uv, lo, hi));
    return s.a > 0.9 && s.a < 0.998 && mp_near(mp_over_deep(s), mp_base());
}
fn mp_in_tray(uv: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>, uvPt: vec2<f32>) -> bool {
    // The tray is 175 pt high at most and the composer never under 70. Steps of 10 pt meet its plain fill
    // on every column, also above its buttons.
    let asking = rune_param(62u) > 0.5;
    let down = select(10.0, 5.0, asking) * uvPt.y;
    let rows = select(23, 180, asking);
    var below = false;
    for (var i: i32 = 1; i < rows; i = i + 1) {
        let at = uv + vec2<f32>(0.0, f32(i) * down);
        if (at.y > 1.0) { break; }
        let s = rune_sample_srgb(clamp(at, lo, hi));
        if (s.a < 0.998) {
            // The gap under a question: the composer's top edge is right below, above its text and buttons.
            // Beside the round corners of both, the gap is up to 27 pt tall.
            for (var j: i32 = 0; asking && !below && j < 12; j = j + 1) {
                let under = at + vec2<f32>(0.0, (4.0 + 2.5 * f32(j)) * uvPt.y);
                if (mp_near(mp_over_deep(rune_sample_srgb(clamp(under, lo, hi))), mp_layer1())) { below = true; }
            }
            if (below) { break; }
            // Beside the composer's round corner the page shows for a moment: 6 pt inwards it does not.
            let inward = vec2<f32>(6.0 * uvPt.x, 0.0);
            if (mp_solid_at(at - inward, lo, hi) || mp_solid_at(at + inward, lo, hi)) { continue; }
            return false;
        }
        if (mp_near(mp_over_deep(s), mp_layer1())) { below = true; break; }
    }
    if (!below) { return false; }
    // A letter of a pill standing on the bare page has no tray around it.
    let wide = vec2<f32>(48.0 * uvPt.x, 0.0);
    if (!mp_solid_at(uv - wide, lo, hi) && !mp_solid_at(uv + wide, lo, hi)) { return false; }
    // Left to the end of the tray: bare page there, or (the conversation) the end of the page itself.
    // In a narrow window that strip is 12 pt wide, with an opaque card of the sidebar (go-usage's quota)
    // right behind it: a longer step than the strip jumps over it on some columns, in vertical bars.
    let left = wide / 6.0;
    for (var i: i32 = 1; i < 192; i = i + 1) {
        let at = uv - left * f32(i);
        if (at.x > lo.x && mp_solid_at(at, lo, hi)) { continue; }
        // This step may have met the tray's own edge: look around it too.
        for (var j: i32 = -1; j < 6; j = j + 1) {
            // Twice, 3 pt apart: one softened pixel of the chat's round corner passes for bare page too, and with a
            // menu open below it the chat's top got a row of dots.
            let p = at + wide * (f32(j) / 6.0);
            let near = vec2<f32>(3.0 * uvPt.x, 0.0);
            if (mp_bare_page(p, lo, hi) && (mp_bare_page(p - near, lo, hi) || mp_bare_page(p + near, lo, hi))) { return true; }
        }
        return false;
    }
    return false;
}

// The tray wears the composer's glass, so it takes the composer's fill as well: light text keeps its colour.
fn mp_tray_fill(c: vec3<f32>) -> vec3<f32> {
    return c + (mp_layer1() - mp_base()) * (vec3<f32>(1.0, 1.0, 1.0) - c);
}

// BetterUI rings every video and picture with a narrow opaque matte of this exact colour (its
// components.js MEDIA_MATTE). The wallpaper never shows through it, and a pixel whose row meets the
// matte on both sides belongs to a picture too: a dark frame that looks like a tint or a drop shadow
// stays opaque. The matte is 6 pt wide, so a 4 pt step cannot jump over it. The softened edge of another
// surface can pass through the very same colour (the search box on Home does), but only one pixel wide:
// a matte also has its colour 2 pt further on, to one side or the other.
fn mp_media_matte() -> vec3<f32> { return vec3<f32>(0.0745098, 0.0823529, 0.1058824); }
fn mp_is_matte(c: vec3<f32>) -> bool { return mp_near(c, mp_media_matte()); }
fn mp_matte_on(uv: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>, axisPt: vec2<f32>) -> bool {
    return mp_is_matte(mp_over_deep(rune_sample_srgb(mp_texel(uv + axisPt * 2.0, lo, hi))))
        || mp_is_matte(mp_over_deep(rune_sample_srgb(mp_texel(uv - axisPt * 2.0, lo, hi))));
}
fn mp_media_guard(uv: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>, axisPt: vec2<f32>) -> bool {
    // A matte is thick the other way too. A table fading out under the chat's top edge has its colour on one row,
    // from side to side, and that row came out as a black line. So two more points are 1 and 2 pt off both ways.
    let both = u_rune.scale / u_rune.pixel_size;
    var found = vec2<f32>(0.0, 0.0); // x back, y ahead
    // Every letter of the chat asks this, and nearly always there is no picture on its row. So a side is given up at the
    // window's edge or after 32 pt of plain page in a row: a picture's matte would have come first. The page is one step
    // short of opaque (prefs.js), so a picture with a flat area in the page's very colour is not taken for it.
    var plain = vec2<f32>(0.0, 0.0);
    // Both ways in turns, with one body: written out twice it takes the GPU driver much longer to compile.
    for (var i: i32 = 2; i <= 601; i = i + 1) {
        let me = select(vec2<f32>(1.0, 0.0), vec2<f32>(0.0, 1.0), i % 2 == 1);
        if (dot(found, me) > 0.5) { continue; }
        let at = uv + axisPt * 4.0 * f32(i / 2) * (me.y - me.x);
        let s = rune_sample_srgb(mp_texel(at, lo, hi));
        let c = mp_over_deep(s);
        if (mp_is_matte(c) && mp_matte_on(at, lo, hi, both) && mp_matte_on(at, lo, hi, both * 0.5)) { found += me; }
        if (found.x + found.y > 1.5) { return true; }
        plain = select(plain * (vec2<f32>(1.0, 1.0) - me), plain + me, s.a < 0.998 && mp_near(c, mp_base()));
        if (dot(plain, me) > 7.5 || min(at.x, at.y) < 0.0 || max(at.x, at.y) > 1.0) { return false; }
    }
    return false;
}

// The middle of the pixel at uv: between two pixels a probe reads a blend, and message and page make the composer's colour.
fn mp_texel(uv: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>) -> vec2<f32> {
    return clamp((floor(uv * u_rune.pixel_size) + vec2<f32>(0.5, 0.5)) / u_rune.pixel_size, lo, hi);
}

// OpenCode fills a table's frame and header, and a message still to be sent, with the composer's own colour, so
// only what lies around tells them apart. The frame is 3 pt wide, with the page's colour 6 pt away on both sides.
// The others end below in the conversation, which is opaque; under the composer the page is one step short of
// it. A menu ends in its own shadow, darker than the page. c0 has to be lighter than the page: the composer in
// a menu's shadow passes through the page's colour, in lines along the menu.
fn mp_in_table(c0: vec3<f32>, uv: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>, uvPt: vec2<f32>) -> bool {
    if (c0.g < mp_base().g + 0.0075) { return false; }
    var start = uv;
    var message = false;
    for (var i: i32 = 0; i < 164; i = i + 1) {
        if (i < 4) {
            // The frame: left and right, up and down, and the two diagonals for its corners.
            let a = f32(i) * 0.78539816;
            let o = vec2<f32>(cos(a), sin(a)) * 6.0 * uvPt;
            let ahead = mp_near(mp_over_deep(rune_sample_srgb(clamp(uv + o, lo, hi))), mp_base());
            let back = mp_near(mp_over_deep(rune_sample_srgb(clamp(uv - o, lo, hi))), mp_base());
            if (ahead && back) { return true; }
            // At either end of the header the frame runs on below: look 9 pt further in, where the rows are.
            if (i == 0 && ahead != back) { start.x += select(9.0, -9.0, ahead) * uvPt.x; }
            continue;
        }
        // Down to the page's colour, in steps that cannot miss the 6 pt between two messages.
        let at = start + vec2<f32>(0.0, f32(i - 3) * 1.5 * uvPt.y);
        if (at.y > hi.y) { return false; }
        let p = mp_over_deep(rune_sample_srgb(mp_texel(at, lo, hi)));
        // A pill's shadow over the composer is lighter than a menu's, but no message has any.
        if (p.g < mp_base().g * 0.9) { return false; }
        // On a message its shadow does not get that dark, but then the message comes between the menu and the page.
        if (mp_near(p, mp_layer1())) { message = false; }
        if (mp_near(p, mp_layer2())) { message = true; }
        if (!mp_near(p, mp_base())) { continue; }
        if (message) { return false; }
        // Beyond the soft shadow the composer casts, whose rounding makes single pixels opaque.
        let on = at + vec2<f32>(0.0, 3.0 * uvPt.y);
        let aside = vec2<f32>(3.0 * uvPt.x, 0.0);
        return mp_near(mp_over_deep(rune_sample_srgb(clamp(on, lo, hi))), mp_base()) && mp_solid_at(on, lo, hi) && mp_solid_at(on - aside, lo, hi) && mp_solid_at(on + aside, lo, hi);
    }
    return false;
}

// A field or a pressed button inside a menu or the composer (layer 02, or a tint, on layer 01)? The first plain
// surface above and below says so: in the chat that surface is the page. Asked only of what is lighter than the page: the
// rest is the shadow between a pill and the composer under it. shade is the scrim over that surface, 1 = none.
fn mp_in_field(uv: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>, uvPt: vec2<f32>, shade: f32) -> bool {
    // 1 = the menu, -1 = the page, 0 = nothing plain yet; x above, y below, nearest first.
    var hit = vec2<f32>(0.0, 0.0);
    // As far as 300 pt: a tall card (the preview in Bots' settings) is one surface too, and with a shorter reach its
    // middle took the chat's glass, in a band. In the chat the page is met long before that.
    for (var i: i32 = 0; i < 120; i = i + 1) {
        if (min(hit.x, hit.y) < 0.0 || hit.x * hit.y > 0.5) { break; }
        let far = select(-1.0, 1.0, i % 2 == 0) * (5.0 + 5.0 * f32(i / 2));
        let s = mp_over_deep(rune_sample_srgb(mp_texel(uv + vec2<f32>(0.0, far * uvPt.y), lo, hi)));
        var what = 0.0;
        if (mp_near(s, mp_layer1() * shade)) { what = 1.0; }
        if (mp_near(s, mp_base()) || mp_near(s, mp_card_fill())) { what = -1.0; }
        if (far < 0.0 && hit.x == 0.0) { hit.x = what; }
        if (far > 0.0 && hit.y == 0.0) { hit.y = what; }
    }
    // On both sides: a message under or over a menu meets it on one, and the page on the other.
    return hit.x + hit.y > 1.5;
}

// OpenCode's image viewer is open, 0..1 while it fades in: a picture has no colours of its own to be told by, and its dark
// parts passed for surfaces in the dialog's shade. What only the viewer has is its zoom bar: 174 x 32 pt in the composer's
// colour, centred, 12 pt above the window's foot, with nothing of the picture around it. Its rows above and below
// the buttons are plain. The wallpaper goes out with it, so the picture is shown exactly as it is.
fn mp_viewer(lo: vec2<f32>, hi: vec2<f32>, uvPt: vec2<f32>, keep: f32) -> f32 {
    if (keep > 0.999) { return 0.0; }
    var least = 1.0;
    var most = 0.0;
    var around = 0.0;
    for (var i: i32 = 0; i < 10; i = i + 1) {
        var o = vec2<f32>(60.0 * f32(i % 3 - 1), select(16.0, 40.0, i < 3));
        if (i == 6) { o = vec2<f32>(-98.0, 28.0); }
        if (i == 7) { o = vec2<f32>(98.0, 28.0); }
        if (i == 8) { o = vec2<f32>(0.0, 47.0); }
        if (i == 9) { o = vec2<f32>(0.0, 7.0); }
        let g = mp_over_deep(rune_sample_srgb(mp_texel(vec2<f32>(0.5 + o.x * uvPt.x, 1.0 - o.y * uvPt.y), lo, hi))).g;
        if (i < 6) { least = min(least, g); most = max(most, g); } else { around = max(around, g); }
    }
    if (most - least > 0.006 || most > mp_layer1().g + 0.004) { return 0.0; }
    return smoothstep(0.3, 0.7, (least - around) / max(mp_layer1().g - around, 0.001));
}

// The right panel at full screen. OpenCode floats the composer and its menus over it, frosting what lies behind, so any
// colour can stand anywhere and none tells a surface: every rule that chose pixels by colour left ragged patches there.
// Here nothing is chosen. The wallpaper lies over the whole panel and gives way little by little: darker with each
// shadow, gone under what is bright. Its strength on this pixel, or -1 anywhere else.
// OpenCode slides the panel in and leaves the part it has not reached yet bare, a black band on the right for a third of
// a second. Bare ground that is flat all around is that band (a shadow only passes through the colour): it comes back as
// the panel itself, told by 2 more than the strength.
// The composer over a full-screen panel: 720 pt wide, in the middle, its foot 20.0 pt over the window's. The plugin tells
// how high it reaches, from its lines. 0..1; the top comes in softly, as attachments make it higher than its lines say.
fn mp_dock(p: vec2<f32>, size: vec2<f32>) -> f32 {
    let wide = rune_param(7u);
    let high = -rune_param(62u) - 20.0;
    if (high < 40.0) { return 0.0; }
    let half = vec2<f32>(min(720.0, wide - 24.0), high) * 0.5;
    let q = abs(p - vec2<f32>(size.x - 7.5 - wide * 0.5, size.y - 20.0 - half.y)) - half + vec2<f32>(10.0, 10.0);
    let away = length(max(q, vec2<f32>(0.0, 0.0))) - 10.0;
    let top = p.y - (size.y - 20.0 - high);
    return (1.0 - smoothstep(-1.0, 0.0, away)) * smoothstep(0.0, 16.0, top);
}
fn mp_open(c0: vec3<f32>, uv: vec2<f32>, uvPt: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>) -> f32 {
    let wide = rune_param(7u);
    let size = vec2<f32>(1.0, 1.0) / uvPt;
    // Full screen: beside it there is no room for the chat, only for the sessions' list.
    if (wide < 700.0 || size.x - wide > 340.0 || rune_param(52u) > 0.5) { return -1.0; }
    // The window's frame under the panel, where the composer's shadow falls: some of its steps are the composer's own
    // colour, and came out with its glass in ragged dots. All of it is frame, told by 4 more than the strength.
    if (uv.y * size.y > size.y - 7.5 && uv.x * size.x > size.x - 7.5 - wide) { return 4.0 + rune_param(1u); }
    let mid = vec2<f32>(size.x - 7.5 - wide * 0.5, (size.y + 37.5) * 0.5);
    let past = abs(uv * size - mid) - vec2<f32>(wide * 0.5, (size.y - 52.5) * 0.5) + vec2<f32>(10.0, 10.0);
    if (length(max(past, vec2<f32>(0.0, 0.0))) > 10.0) { return -1.0; }
    if (mp_near(c0, mp_deep())) {
        var flat = true;
        for (var i: i32 = 0; i < 4; i = i + 1) {
            let o = vec2<f32>(select(-1.0, 1.0, i % 2 == 0), select(-1.0, 1.0, i > 1)) * 5.0 * uvPt;
            let there = mp_over_deep(rune_sample_srgb(clamp(uv + o, lo, hi)));
            // Across the band's edge there is the panel.
            flat = flat && (mp_near(there, mp_deep()) || there.g >= mp_base().g - 0.004);
        }
        if (flat) { return 2.0 + rune_param(11u); }
    }
    let base = mp_base();
    let over = c0 - base;
    let shade = clamp((c0.r + c0.g + c0.b) / max(base.r + base.g + base.b, 0.001), 0.0, 1.0);
    // The composer has its own slider here too.
    let strength = mix(rune_param(11u), rune_param(3u), mp_dock(uv * size, size));
    return strength * shade * (1.0 - smoothstep(0.15, 0.7, max(over.r, max(over.g, over.b))));
}
fn mp_open_paint(own: vec3<f32>, open: f32, uv: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>, uvPt: vec2<f32>) -> vec4<f32> {
    let c0 = select(select(own, mp_base(), open > 1.5), mp_deep(), open > 3.5);
    let k = open - select(0.0, 2.0, open > 1.5) - select(0.0, 2.0, open > 3.5);
    let blur = max(rune_param(4u), 0.0);
    let soft = smoothstep(6.0, 16.0, blur) * clamp(rune_param(6u), 0.0, 1.0);
    let frost = mp_matte(blur);
    let wp = mp_frost(mp_wall_blur(uv, lo, hi, uvPt * max(blur, 0.01), soft), frost, clamp(rune_param(5u), 0.0, 1.0));
    let size = vec2<f32>(1.0, 1.0) / uvPt;
    let back = mp_adapt(wp, k, rune_param(63u) * mp_dock(uv * size, size)) + mp_satin(frost, 0.0, k, floor(uv * u_rune.pixel_size));
    let one = vec3<f32>(1.0, 1.0, 1.0);
    return rune_from_srgb(vec4<f32>(clamp(c0 + (one - c0) * back, vec3<f32>(0.0, 0.0, 0.0), one), 1.0));
}

// A picture's own mark, which its plugin puts on it (see STAMP): the last two bits of its colours count 0 1 2 3 from one
// column to the next, two steps on in each row, green and red one and two ahead. Nothing else in the window does, and a
// picture's own colours, which may be any surface's, have no part in it. Asked towards each corner, for the borders.
fn mp_bits(c: vec3<f32>) -> vec3<i32> { return vec3<i32>(floor(c * 255.0 + vec3<f32>(0.5, 0.5, 0.5))) & vec3<i32>(3, 3, 3); }
fn mp_stamped(c0: vec3<f32>, uv: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>) -> bool {
    let own = mp_bits(c0);
    if (((own.g - own.b) & 3) != 1 || ((own.r - own.b) & 3) != 2) { return false; }
    for (var corner: i32 = 0; corner < 4; corner = corner + 1) {
        let dir = vec2<i32>(select(1, -1, corner % 2 == 1), select(1, -1, corner > 1));
        var all = true;
        for (var i: i32 = 1; i < 4; i = i + 1) {
            let d = dir * vec2<i32>(i % 2, i / 2);
            let there = mp_bits(rune_sample_srgb(clamp(uv + vec2<f32>(d) * 2.0 * lo, lo, hi)).rgb);
            let code = (own.b + d.x + 2 * d.y) & 3;
            if (there.b != code || there.g != ((code + 1) & 3) || there.r != ((code + 2) & 3)) { all = false; break; }
        }
        if (all) { return true; }
    }
    return false;
}

// QUICK-END (the stand-in shader uses everything above this line)
// Layer 02 in a shadow (a message or a card under a menu), 1.5 steps darker at least.
fn mp_shaded2(c: vec3<f32>) -> bool {
    return c.g < mp_layer2().g - 0.0055 && mp_shadow_of(c, mp_layer2()) < 0.999;
}
// The shadow a menu casts on a message passes through the composer's colour and the page's, so the colour alone does not
// say what it lies on. Walked pixel by pixel it does: the shadow climbs gently to layer 02. A field in the menu starts
// with a jump, the composer and the page never get that light, and the menu ends in a thin dim border. Letters are stepped over.
fn mp_on_message(c0: vec3<f32>, uv: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>) -> bool {
    // A letter starts on whatever lies beside it, and has to meet the shadow before layer 02.
    let letter = c0.g > mp_layer2().g + 0.0055;
    var was = 0.0;
    var top = 0.0;
    var shade = false;
    var dead = false;
    for (var i: i32 = 0; i < 288; i = i + 1) {
        let n = i % 36;
        if (n == 0) { was = select(c0.g, -1.0, letter); top = select(0.0, c0.g, letter); shade = !letter; dead = false; }
        if (dead) { continue; }
        let a = f32(i / 36) * 0.78539816;
        let p = mp_over_deep(rune_sample_srgb(clamp(uv + round(vec2<f32>(cos(a), sin(a)) * 1.2) * f32(n + 1) * 2.0 * lo, lo, hi)));
        if (p.g > mp_layer2().g + 0.0055) { top = max(top, p.g); continue; }
        if ((top > 0.0 && top < 0.35) || (was >= 0.0 && (p.g < was - 0.0100 || p.g > was + select(0.0170, 0.0300, top > 0.0)))) { dead = true; continue; }
        if (mp_near(p, mp_layer2())) {
            if (shade) { return true; }
            dead = true;
            continue;
        }
        shade = shade || mp_shaded2(p);
        was = p.g;
        top = 0.0;
    }
    return false;
}
// Bare ground at o points from the window's right edge on this row (or, under a dialog's scrim,
// a lit dialog pixel, which the gap probe must not mistake for the panel).
fn mp_gap(o: f32, y: f32, lo: vec2<f32>, hi: vec2<f32>, uvPt: vec2<f32>, keep: f32) -> bool {
    let c = mp_over_deep(rune_sample_srgb(clamp(vec2<f32>(1.0 - o * uvPt.x, y), lo, hi)));
    // Not mp_vote: this is called from many places, and the few tokens that matter compile faster.
    if (keep > 0.999) { return mp_near(c, mp_deep()); }
    return mp_dimmed(c, mp_deep() * keep) || mp_near(c, mp_base()) || mp_near(c, mp_layer1()) || mp_near(c, mp_layer2());
}

// Where the gap left of the right panel is, in points from the window's right edge (0 = no panel).
// Found from the pixels of this very frame, so the frosted area follows the panel while it opens or
// is dragged: Rune only stores the new width (Layout.SideWidth, uniform 7) when the drag ends. The
// panel's edge is one straight line, so it is measured on fixed rows, the same for every pixel: the
// panel's tab strip (44 pt down) and, if something covers that, the row under it. There both sides
// of the gap are always OpenCode's own surface, whatever the panel shows below. Measured on each
// pixel's own row instead, a web page or a dark card gave every row an edge of its own (bands).
// The stored width is where the search starts: probes 2 pt apart from 20 pt inside it to 44 pt
// beyond it, stopping at the first run of bare ground at least 4 pt wide. While a drag is under way
// that misses, and the row is walked from the right edge in 3 pt steps instead. A tall menu can cover both
// rows (the model picker with the terminal open): then rows 60 pt apart further down, near the stored width only.
fn mp_side_edge(lo: vec2<f32>, hi: vec2<f32>, uvPt: vec2<f32>, keep: f32) -> f32 {
    let seed = rune_param(7u);
    if (seed < 0.5) { return 0.0; }
    let lim = 0.9 / uvPt.x;
    for (var r: i32 = 0; r < 24; r = r + 1) {
        let y = select(40.0 + 60.0 * f32(r), 44.0, r == 0) * uvPt.y;
        if (y > hi.y) { break; }
        var run: i32 = 0;
        var start = 0.0;
        for (var i: i32 = 0; i < 33; i = i + 1) {
            let o = max(seed - 20.0 + f32(i) * 2.0, 1.0);
            if (mp_gap(o, y, lo, hi, uvPt, keep)) {
                if (run == 0) { start = o; }
                run = run + 1;
                if (run >= 3 && !mp_gap(start + 14.0, y, lo, hi, uvPt, keep)) { return start; }
            } else {
                run = 0;
            }
        }
        if (r > 1) { continue; }
        // The window's own margin right of the panel is bare ground too: skip it first. Then only
        // the first probe of each run of bare ground can be the gap, and only if the run is narrow:
        // 14 pt further left is the chat again.
        var inPanel = false;
        var inRun = false;
        for (var i: i32 = 0; i < 640; i = i + 1) {
            let o = 2.0 + f32(i) * 3.0;
            if (o > lim) { break; }
            let bare = mp_gap(o, y, lo, hi, uvPt, keep);
            if (!inPanel) {
                inPanel = !bare;
                continue;
            }
            if (!bare) {
                inRun = false;
                continue;
            }
            if (inRun) { continue; }
            inRun = true;
            // Right of the gap is the panel's own surface; right of a dark card's margin it is text.
            // (Checked 3, 6 and 9 pt to the right: the divider's highlight may sit between.)
            var rv = vec4<f32>(0.0, 0.0, 0.0, 0.0);
            for (var k: i32 = 1; k <= 3; k = k + 1) {
                rv += mp_vote(mp_over_deep(rune_sample_srgb(clamp(vec2<f32>(1.0 - (o - 3.0 * f32(k)) * uvPt.x, y), lo, hi))), keep);
            }
            // Only a few pixels of the gap are exactly bare ground (the panels' borders and shadows
            // take the rest), so the probe that hit it is enough.
            if (rv.y + rv.z > 0.5 && !mp_gap(o + 14.0, y, lo, hi, uvPt, keep)) {
                return select(o, o - 1.5, mp_gap(o - 1.5, y, lo, hi, uvPt, keep));
            }
        }
    }
    return 0.0;
}

// 0 outside the right panel, 1 inside it, 2 on a web page shown in it, 3 inside it on a row where a menu (or its
// shadow) covers the gap. Only beside the panel does the gap reach this row: the bottom panel and the status bar
// run straight through, so a row without it is not the panel, unless the gap goes on further down: bare ground
// with the chat 14 pt to its left. Under the bottom panel the ground is bare there too. A web page (uniform 52: the browser's tab is showing) fills its rows
// from edge to edge, so the panel's left margin is not OpenCode's colour there; beside the tabs and
// the address bar it is.
fn mp_side_at(uv: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>, uvPt: vec2<f32>, keep: f32) -> i32 {
    let edge = mp_side_edge(lo, hi, uvPt, keep);
    if (edge < 0.5 || (1.0 - uv.x) / uvPt.x >= edge + 3.0) { return 0; }
    var gap = false;
    var row = uv.y;
    // Eight probes a row: this one, then every 24 pt down.
    for (var i: i32 = 0; i < 640; i = i + 1) {
        if (i > 0 && i % 8 == 0) { row += 24.0 * uvPt.y; }
        if (row > hi.y) { break; }
        let o = edge - 1.0 + 0.7 * f32(i % 8);
        if (!mp_gap(o, row, lo, hi, uvPt, keep)) { continue; }
        if (i < 8) { gap = true; break; }
        // A web page under a menu cannot be told from the menu.
        if (rune_param(52u) < 0.5 && !mp_gap(o + 14.0, row, lo, hi, uvPt, keep)) { return 3; }
    }
    if (!gap) { return 0; }
    if (rune_param(52u) < 0.5) { return 1; }
    let m = mp_over_deep(rune_sample_srgb(clamp(vec2<f32>(1.0 - (edge - 5.0) * uvPt.x, uv.y), lo, hi)));
    return select(2, 1, mp_count(mp_vote(m, keep)) > 0.5);
}

// Inside a card in the left sidebar (go-usage's quota card, bots)? Those cards use the chat's
// colour, so on their own they would take the chat's strength and read as a hole in the sidebar.
// Walking right from the pixel, a sidebar card ends in a short stretch of bare ground (the sidebar's
// padding plus the gap, at most 40 pt) followed by the chat frame, all within 440 pt of the window's
// left edge. The chat itself ends far further right, so it never matches.
fn mp_in_sidebar(uv: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>, uvPt: vec2<f32>, keep: f32) -> bool {
    let xl = uv.x / uvPt.x;
    if (xl > 440.0) { return false; }
    var bare = 0.0;
    var gapX = 0.0;
    for (var i: i32 = 1; i < 160; i = i + 1) {
        let x = xl + f32(i) * 3.0;
        if (x > 480.0) { break; }
        let v = mp_vote(mp_over_deep(rune_sample_srgb(clamp(vec2<f32>(x * uvPt.x, uv.y), lo, hi))), keep);
        let isBare = v.x > 0.5;
        if (isBare) {
            bare = bare + 3.0;
            gapX = x;
            if (bare > 40.0) { return false; }
        } else if (bare > 2.0 && v.y + v.z > 0.5) {
            // The gap beside the sidebar runs the whole height of the window. The drop shadow of a
            // menu passes through the same colour, but only there.
            // Beside the chat's round corner this row's gap is wider than the gap up there, so its last probe may
            // lie under the chat: look a little to the left too, or the card's lower edge comes out as a comb.
            // A second height for when the terminal covers the first one. The gap left of the right panel is as bare,
            // but what ends there is a narrow chat, not a card.
            if (rune_param(7u) > 0.5 && gapX > 1.0 / uvPt.x - rune_param(7u) - 24.0) { return false; }
            for (var j: i32 = 0; j < 8; j = j + 1) {
                let far = select(select(0.8, 0.62, j > 3), select(0.2, 0.38, j > 3), uv.y > 0.5);
                if (mp_vote(mp_over_deep(rune_sample_srgb(vec2<f32>((gapX - 3.0 * f32(j % 4)) * uvPt.x, far))), keep).x > 0.5) { return true; }
            }
            return false;
        }
    }
    return false;
}

// On a hovered or chosen card that lies on the bare ground (a bot in the sidebar)? Its fill is the ground lifted, a colour
// no other surface has when lifted, but in the middle of a tall card there is no ground within reach of the rings, and a
// picture on it breaks the even colour: it was taken for a photo and left opaque, in columns. So look up and down, past
// the picture. A dark photo in the chat meets the chat first. One match alone may be a pixel of the picture.
fn mp_on_ground(uv: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>, uvPt: vec2<f32>) -> bool {
    var ground = vec2<f32>(0.0, 0.0); // x above, y below
    var other = vec2<f32>(0.0, 0.0);
    for (var i: i32 = 2; i < 82; i = i + 1) {
        let me = select(vec2<f32>(1.0, 0.0), vec2<f32>(0.0, 1.0), i % 2 == 1);
        if (dot(ground, me) > 1.5) { continue; }
        let at = uv + vec2<f32>(0.0, uvPt.y * 4.0 * f32(i / 2) * (me.y - me.x));
        let v = mp_vote(mp_over_deep(rune_sample_srgb(mp_texel(at, lo, hi))), mp_keep);
        ground += me * v.x;
        other += me * (v.y + v.z);
        if (dot(other, me) > 2.5) { return false; }
    }
    return min(ground.x, ground.y) > 1.5;
}

// The host fades a new session in (about 0.3 s): its composer and logo go in a straight line from
// the page's colour to their own, so for a moment they match no known colour. Told apart by shape:
//   x = 1 composer (the same colour goes on 230 pt to one side, wider than any card)
//   x = 2 logo (the page's colour within 60 pt on both sides, as between its letters)
//   y = how far the fade has got for that colour
fn mp_fading(c: vec3<f32>, uv: vec2<f32>, lo: vec2<f32>, hi: vec2<f32>, uvPt: vec2<f32>, block: bool) -> vec2<f32> {
    let d = c - mp_base();
    let toComposer = mp_layer1() - mp_base();
    let toLogo = mp_logo_letters() - mp_base();
    let a = dot(d, toComposer) / max(dot(toComposer, toComposer), 0.000001);
    let b = dot(d, toLogo) / max(dot(toLogo, toLogo), 0.000001);
    let onComposer = a > 0.05 && a < 1.05 && mp_same(d, toComposer * a, 0.006);
    let onLogo = block && b > 0.03 && b < 1.05 && mp_same(d, toLogo * b, 0.006);
    if (!onComposer && !onLogo) { return vec2<f32>(0.0, 0.0); }
    var wide = vec2<f32>(0.0, 0.0);
    var page = vec2<f32>(0.0, 0.0);
    for (var i: i32 = 0; i < 16; i = i + 1) {
        let k = i / 2;
        let far = select(10.0 * f32(k + 1), 230.0 + 15.0 * f32(k - 6), k > 5);
        let way = select(1.0, -1.0, i % 2 == 1);
        let s = mp_over_deep(rune_sample_srgb(clamp(uv + vec2<f32>(way * far * uvPt.x, 0.0), lo, hi)));
        let side = vec2<f32>(max(way, 0.0), max(-way, 0.0));
        if (k > 5) {
            if (mp_same(s, c, 0.0025)) { wide += side; }
        } else if (mp_same(s, mp_base(), 0.0025)) { page += side; }
    }
    // The logo first: its grey passes through the composer's, and its letters reach just as far.
    if (onLogo && min(page.x, page.y) > 0.5) { return vec2<f32>(2.0, clamp(b, 0.0, 1.0)); }
    if (onComposer && max(wide.x, wide.y) > 1.5) { return vec2<f32>(1.0, clamp(a, 0.0, 1.0)); }
    return vec2<f32>(0.0, 0.0);
}

@fragment
fn fs_main(in: RuneShaderIn) -> @location(0) vec4<f32> {
    let uv = in.uv;
    // Half-texel clamp: the whole window is the shader layer, so [lo, hi] is the window
    // rectangle in uv units and every probe / tap stays inside both textures.
    let lo = vec2<f32>(0.5, 0.5) / u_rune.pixel_size;
    let hi = vec2<f32>(1.0, 1.0) - lo;
    mp_keep = 1.0 - mp_scrim(lo);
    let keep = mp_keep;
    let raw = rune_sample_srgb(uv);
    let dots = mp_key_part(mp_flat(raw));
    let c0 = mp_over_deep(raw);
    let enabled = rune_param(0u);
    if (keep > 0.999 && mp_stamped(c0, uv, lo, hi)) { return rune_from_srgb(vec4<f32>(c0, 1.0)); }
    let viewer = mp_viewer(lo, hi, u_rune.scale / u_rune.pixel_size, keep);
    let shut = 1.0 - viewer;
    let kd = rune_param(1u) * shut;
    let kb = rune_param(2u) * shut;
    let kl = rune_param(3u) * shut;
    let ks = rune_param(11u) * shut;
    if (enabled < 0.5) {
        // Off, another theme or the light scheme: the window exactly as the host drew it.
        return rune_sample(uv);
    }
    if (keep > 0.999 && mp_is_matte(c0) && mp_matte_on(uv, lo, hi, vec2<f32>(u_rune.scale / u_rune.pixel_size.x, 0.0)) && mp_matte_on(uv, lo, hi, vec2<f32>(0.0, u_rune.scale / u_rune.pixel_size.y))) { return rune_from_srgb(vec4<f32>(c0, 1.0)); }
    if (rune_param(48u) > 0.5 && mp_in_panel(uv, lo, hi, u_rune.scale / u_rune.pixel_size)) { return rune_from_srgb(vec4<f32>(c0, 1.0)); }
    let open = mp_open(c0, uv, u_rune.scale / u_rune.pixel_size, lo, hi);
    if (open >= 0.0 && mp_key_part(mp_flat(raw)) <= 0.0) { return mp_open_paint(c0, open, uv, lo, hi, u_rune.scale / u_rune.pixel_size); }
    let textOn = rune_param(47u) > 0.5;
    let textUser = vec3<f32>(rune_param(42u), rune_param(43u), rune_param(44u));
    let textA = select(0.0, mp_text_cov(c0), textOn);
    if (viewer > 0.99) {
        // Only what lies in the shade behind the viewer still takes its own colour from the key colours.
        var shown = mp_flat(raw);
        if (dots > 0.0 && dots < keep + 0.02) { shown = mix(c0, mp_unpack(rune_param(60u)), dots * keep); }
        return rune_from_srgb(vec4<f32>(shown, 1.0));
    }
    if (kd + kb + kl + ks <= 0.0001 && rune_param(54u) < 0.5) {
        if (textA > 0.0) {
            let base0 = mp_base();
            return rune_from_srgb(vec4<f32>(base0 + (textUser - base0) * textA * clamp(rune_param(45u), 0.0, 1.0), 1.0));
        }
        return rune_from_srgb(vec4<f32>(c0, 1.0));
    }

    // uv offset of one logical point on each axis (scale = device px per point).
    let uvPt = u_rune.scale / u_rune.pixel_size;
    let r1 = uvPt * 3.5;
    let r2 = uvPt * 9.0;
    let r3 = uvPt * 20.0;
    // One device pixel around: texel centres, so flat areas and corners read exact colours.
    let logoOn = rune_param(36u) > 0.5;
    var rings: array<MpRing, 4>;
    var edgeAll = vec2<f32>(0.0, 0.0); // see mp_rim
    var edgeUp = vec2<f32>(0.0, 0.0);
    let center = mp_vote(c0, keep);
    let calm = keep > 0.999 && rune_param(51u) < 0.5
        && (center.x > 0.5 || mp_near(c0, mp_base()) || (center.z > 0.5 && !logoOn && rune_param(52u) < 0.5));
    for (var i: i32 = 0; i < 32; i = i + 1) {
        let n = i / 8;
        // Plain ground, page or composer all around: nothing below reads the two far rings.
        if (i == 16 && calm && dot(rings[0].votes.xyz, center.xyz) >= 3.0 && (center.x < 0.5 || rings[1].votes.x >= 7.0)) { break; }
        var r = lo * 2.83;
        if (n == 1) { r = r1; }
        if (n == 2) { r = r2; }
        if (n == 3) { r = r3; }
        let a = f32(i) * 0.78539816;
        let c = mp_over_deep(rune_sample_srgb(mp_texel(uv + vec2<f32>(cos(a), sin(a)) * r, lo, hi)));
        let vote = mp_vote(c, keep);
        let tinted = mp_tint(c, keep);
        rings[n].votes += vote;
        if (n == 1) {
            let e = mp_edge(c, keep);
            edgeAll += e;
            if (i % 8 > 4) { edgeUp += e; }
        }
        rings[n].tint += tinted;
        if (mp_same(c, c0, 0.0025)) { rings[n].flat_ += 1.0; }
        if (mp_count(vote) < 0.5 && tinted < 0.5 && max(c.r, max(c.g, c.b)) > 0.18) { rings[n].pic += 1.0; }
        if (logoOn) {
            if (mp_logo_colour(c)) { rings[n].logo += 1.0; rings[n].logoG += c.g; }
            if (mp_logo_colour(c) || mp_logo_line(c) || mp_same(c, mp_base(), 0.003) || mp_text_cov(c) > 0.0) { rings[n].logoBay += 1.0; }
        }
        if (max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)) > 0.08) { rings[n].hue += 1.0; }
        if (keep < 0.999 && (mp_lift(c, mp_base()) || mp_lift(c, mp_layer1()))) { rings[n].high += 1.0; }
        if (mp_near(c, mp_card_fill())) { rings[n].card += 1.0; }
        if (mp_near(c, mp_base())) { rings[n].bare += 1.0; }
        if (mp_smoke_fill(c, keep)) { rings[n].smoke += 1.0; }
        if (textOn) { rings[n].textk = max(rings[n].textk, mp_text_cov(c)); }
    }
    let g0 = rings[0];
    let g1 = rings[1];
    let v0 = g0.votes;
    let v1 = g1.votes;
    // Deep inside a picture or BetterUI's board: nothing of OpenCode's within 20 pt, so it stays as drawn. Said here, before
    // the long searches below, which would come to the same.
    if (keep > 0.999 && raw.a > 0.998 && textA <= 0.0 && rune_param(36u) + rune_param(48u) + rune_param(50u) + rune_param(51u) + rune_param(52u) < 0.5
        && mp_count(center) + mp_count(v0) + mp_count(v1) + mp_count(rings[2].votes) + mp_count(rings[3].votes) < 0.5
        && g0.tint + g1.tint + rings[2].tint + rings[3].tint + g0.smoke + g1.smoke < 0.5 && !mp_smoke_fill(c0, keep)) {
        return rune_from_srgb(vec4<f32>(mix(c0, mp_unpack(rune_param(60u)), dots), 1.0));
    }
    // The right panel has its own strength, and a web page in it another. Bare ground is neither.
    // Skipped when nothing would change: the search costs samples.
    var side: i32 = 0;
    let tray = keep > 0.999 && raw.a > 0.998 && center.x < 0.5 && center.z < 0.5 && rune_param(50u) < 0.5 && mp_in_tray(uv, lo, hi, uvPt);
    if (center.x < 0.5 && (tray || abs(ks - kb) > 0.001 || rune_param(52u) > 0.5)) { side = mp_side_at(uv, lo, hi, uvPt, keep); }
    if (side == 2 && rune_param(53u) < 0.001) { return rune_from_srgb(vec4<f32>(c0, 1.0)); }
    let cCls = mp_pick(center);
    // Smoked glass: the card's own colours, and whatever is drawn on them (letters, lines, icons) by
    // how much card touches it. The inside of a chart bar or a picture keeps its colour.
    let onSmoke = mp_smoke_fill(c0, keep);
    let smokeW = select(clamp((g0.smoke + g1.smoke) / 6.0, 0.0, 1.0), 1.0, onSmoke);
    let smoked = cCls < 0 && (onSmoke || g0.smoke >= 1.0 || g1.smoke >= 3.0);
    // Recolour only for a large flat logo block: the centre and most probes in rings 0 and 1.
    // Uniform 36 is on only on the new-session screen, so Signal's aurora on Home is never touched.
    // The logo sits on the bare page: 9 and 20 points away the probes still read a logo colour, the
    // base or the text key. A soft gradient (Signal's aurora) that crosses the logo greys does not.
    let logoAround = rune_param(36u) > 0.5 && g0.logo + g1.logo > 8.0 && rings[2].logoBay + rings[3].logoBay >= 13.0;
    let logoOwn = mp_logo_colour(c0) || mp_logo_line(c0);
    // A thin seam between two blocks (any colour the host leaves there) with logo all around it
    // takes the colour of its neighbours, so no dotted lines show through the recoloured logo.
    let logoSeam = !logoOwn && g0.logo >= 6.0 && max(c0.r, max(c0.g, c0.b)) < 0.25;
    var fade = vec2<f32>(0.0, 0.0);
    if (rune_param(51u) > 0.5) { fade = mp_fading(c0, uv, lo, hi, uvPt, rune_param(36u) > 0.5 && g1.flat_ >= 3.0); }
    let isLogo = (logoAround && (logoOwn || logoSeam)) || fade.x > 1.5;
    // A text pixel: on the key blend, next to (or in) a glyph stroke that is mostly key colour.
    let isText = textA > 0.0 && max(textA, g0.textk) > select(0.5, 0.03, rune_param(51u) > 0.5);
    var cls: i32 = -1;
    var lit = center.w;
    var solid = false;
    var shadeK = 1.0;
    var cb = c0; // the colour the wallpaper is blended onto
    if (side == 2) {
        // A web page is a picture as a whole: the same amount of wallpaper everywhere on it.
        cls = 1;
        lit = 1.0;
    } else if (cCls >= 0 && mp_weight(v0, cCls) >= 3.0) {
        // A token-coloured pixel whose touching neighbours share the token: that surface.
        cls = cCls;
    } else {
        // Borders first, then text, icons and hover tints: the surrounding surface decides,
        // nearest ring first.
        let v2 = rings[2].votes;
        let v3 = rings[3].votes;
        var seen = v0;
        cls = mp_raised(v0);
        if (cls < 0) {
            seen = v1;
            if (mp_count(v1) >= 2.0) { cls = mp_pick(v1); }
        }
        if (cls < 0) {
            seen = v1 + v2 + v3;
            cls = mp_pick(seen);
        }
        lit = 0.0;
        if (cls < 0) {
            cls = 1;
        } else if (seen.w * 2.0 > mp_count(seen)) {
            lit = 1.0;
            // Dark pixels outside an open dialog see it from afar: only what touches the dialog's own
            // colours, or a hovered row of it, belongs to it.
            if (keep < 0.999 && max(c0.r, max(c0.g, c0.b)) < 0.2 && v0.w + g0.high < 0.5 && !mp_lift(c0, mp_base()) && !mp_lift(c0, mp_layer1())) { lit = 0.0; }
        }
        // Pictures, avatars and filled buttons stay opaque: few surface pixels around, and
        // neither a flat hover tint, text on one, nor a soft shadow (the page under a shadow
        // is not fully opaque, a picture is).
        let n1 = mp_count(v1);
        let n2 = mp_count(v2);
        let n3 = mp_count(v3);
        let near = mp_count(v0) >= 2.0 || n1 >= 4.0 || n1 + n2 >= 8.0;
        // Tints, plates and drop shadows are surface chrome only when an actual theme token is close:
        // a dark picture (a video frame, a photo) can match the same colours, but has no surface
        // around it. The wider ring still finds a shadow beside a small menu.
        // The middle of the active tab is far from any bare token, but its own tint is all around it.
        let tintAround = n3 >= 1.0 && g1.tint + rings[2].tint + rings[3].tint >= 12.0;
        // The same for a tall hovered row or tinted card, whose middle has no token within 20 pt: one flat tint in every
        // direction. A dark photo is never that even.
        let tintFlat = mp_tint(c0, keep) > 0.5 && g0.flat_ + g1.flat_ + rings[2].flat_ + rings[3].flat_ >= 26.0;
        let surfaceNear = mp_count(v0) + n1 + n2 >= 1.0 || n3 >= 5.0 || tintAround || tintFlat;
        let tint = surfaceNear && (n2 + n3 >= 2.0 || tintFlat) && ((mp_tint(c0, keep) > 0.5 && g0.flat_ >= 5.0 && g1.flat_ >= 3.0) || g1.tint >= 5.0 || n1 + n2 + g1.tint + rings[2].tint >= 9.0);
        // A card filled with a hover / selected tint (Signal's plates: bg-base plus surface-hover)
        // is a surface all over, not only within 20 pt of a bare token pixel: a flat tinted
        // pixel, or text with tinted plate all around it. A photo never lifts every channel of a
        // token by the same amount across that many probes.
        let plate = surfaceNear && (mp_tint(c0, keep) > 0.5 || g0.tint + g1.tint + rings[2].tint + rings[3].tint >= 8.0);
        // Near-black grey content (Signal's animated dot field seen through a card) is never worth
        // keeping opaque: left solid it punches black specks into the glass. Only on a surface,
        // though: surface or tint probes 3.5 pt around. Dark details inside a picture (a bot
        // avatar's eyes) have picture all around and stay opaque.
        let hiC = max(c0.r, max(c0.g, c0.b));
        let loC = min(c0.r, min(c0.g, c0.b));
        let darkGrey = surfaceNear && hiC < 0.17 && hiC - loC < 0.03 && n1 + g1.tint >= 4.0;
        // Inside a picture: no surface or tint pixel touching it and none 3.5 pt around, only
        // lit picture content (a bot avatar's dark eyes inside its grey body). Always opaque,
        // even when a surface is close enough for the wider rings to call it text. Dark
        // backgrounds (Signal's field) are not lit picture and keep their glass.
        // Small pictures only: a bare surface token 9 pt away (an avatar on the sidebar), so a
        // wide coloured field (Signal's aurora) never qualifies.
        // A popover's or menu's drop shadow: a surface token darkened evenly. Glass like the
        // surface under it, so its edge fades smoothly instead of a solid stepped band. Not
        // darkened further: Signal's dark field matches too and would turn into a slab.
        shadeK = select(1.0, mp_shadow(c0), surfaceNear);
        let inPicture = mp_count(v0) < 1.0 && n1 + g1.tint < 1.0 && g1.pic >= 6.0 && n2 >= 2.0;
        solid = (inPicture && shadeK > 0.999) || !(near || tint || plate || darkGrey || shadeK < 0.999 || raw.a < 0.998);
        // On Signal's pages every grey is drawing, never a photo: letters, bars, the month's squares.
        // They take the wallpaper all alike, so no square shows a second one inside it.
        if (rune_param(50u) > 0.5 && hiC - loC < 0.06 && g0.hue + g1.hue < 1.0) { solid = false; }
        if (!solid && rune_param(48u) > 0.5) { solid = mp_in_preview(uv, lo, hi, uvPt); }
        // A picture on the sidebar (a bot's face) stays as drawn up to its edge: the ground nearby made its rim pass for
        // text, and the wallpaper came through in patches. Letters and icons are thin, and of an even grey where they are not.
        if (cls == 0 && !isText && !isLogo && dots <= 0.0 && hiC > 0.18 * keep && hiC - loC > 0.0175 * keep && mp_count(v0) < 0.5 && g0.tint < 2.5 && mp_tint(c0, keep) < 0.5) { solid = true; }
        // A marked card on the sidebar is one sheet of the sidebar's glass, up to the edge of the picture on it.
        if (side == 0 && cCls < 0 && !smoked && (solid || cls != 0) && g0.flat_ >= 2.0 && mp_lift(c0, mp_deep() * keep) && mp_on_ground(uv, lo, hi, uvPt)) {
            cls = 0;
            lit = select(0.0, 1.0, keep > 0.999);
            solid = false;
        }
        // A picture BetterUI framed (or a video inside its player): the matte on both sides of this
        // row means the wallpaper must not show through, whatever the pixels look like.
        if (!solid && keep > 0.999 && cCls < 0 && !smoked && mp_media_guard(uv, lo, hi, vec2<f32>(uvPt.x, 0.0))) {
            return rune_from_srgb(vec4<f32>(c0, 1.0));
        }
    }

    // The same for a pixel of the picture that happens to be exactly a surface colour (a thin band of a
    // soft glow). Few of its neighbours share the colour, as on no real surface, and the matte has to be
    // there on all four sides: the page between two pictures has it on two.
    if (cCls >= 0 && side != 2 && keep > 0.999 && mp_count(v1) + mp_count(rings[2].votes) + mp_count(rings[3].votes) < 18.0
        && mp_media_guard(uv, lo, hi, vec2<f32>(uvPt.x, 0.0)) && mp_media_guard(uv, lo, hi, vec2<f32>(0.0, uvPt.y))) {
        return rune_from_srgb(vec4<f32>(c0, 1.0));
    }

    // A drop shadow is the page (or a card) darkened, whatever stands next to it: it keeps the page's
    // wallpaper up to the very edge of the menu that casts it. On its way it crosses the colour of the
    // bare ground, but the ground is an area and that is a line a pixel or two wide.
    // Behind an open dialog the darkened tokens lie so close together that a shadow crosses them all.
    let far = v1 + rings[2].votes + rings[3].votes;
    let crossing = keep < 0.999 && center.w < 0.5 && (cCls == 0 || (cCls == 2 && far.z < 9.0));
    // The chat's own edge also darkens the ground beside it: there three probes on one side are bare ground.
    let atGap = keep > 0.999 && v1.x >= 3.0;
    if (side != 2 && !solid && !atGap && (cCls < 0 || crossing || mp_near(c0, mp_deep())) && far.x < 7.0) {
        let onPage = mp_shadow_of(c0, mp_base()) < 0.999;
        let onCard = v0.z < 1.0 && g1.card + rings[2].card + rings[3].card >= 1.0 && mp_shadow_of(c0, mp_card_fill()) < 0.999;
        if (onPage || onCard) {
            cls = 1;
            lit = select(0.0, 1.0, keep > 0.999 || v0.w >= 3.0);
        }
    }

    // The shadow of a menu on a message (or on a card in its colour) keeps the message's glass, up to the menu's edge.
    let onMessage = side != 2 && keep > 0.999 && mp_count(v0) < 7.0 && c0.g > mp_base().g * 0.75
        && ((!mp_near(c0, mp_layer2()) && mp_shadow_of(c0, mp_layer2()) < 0.999) || (cls == 2 && c0.g > mp_layer2().g + 0.0055)) && mp_on_message(c0, uv, lo, hi);
    if (onMessage) { cls = 1; lit = 1.0; solid = false; }

    // Where the composer's own shadow is almost gone, rounding leaves page pixels a step or two apart: few share
    // the exact colour with their neighbours, and the composer below was asked instead, in a row of dots along its
    // top. The page's colour is never the composer (the tray of queued messages has its own test further down).
    // Only with the page itself above: the composer in the shadow of its own menu has the same colour.
    if (cls == 2 && side == 0 && !solid && keep > 0.999 && mp_same(c0, mp_base(), 0.009)
        && mp_same(mp_over_deep(rune_sample_srgb(clamp(uv - vec2<f32>(0.0, r2.y), lo, hi))), mp_base(), 0.009)
        && mp_same(mp_over_deep(rune_sample_srgb(clamp(uv - vec2<f32>(0.0, r3.y), lo, hi))), mp_base(), 0.0045)) { cls = 1; lit = 1.0; }

    let table = cls == 2 && side != 2 && !solid && keep > 0.999 && mp_in_table(c0, uv, lo, hi, uvPt);
    if (table) { cls = 1; }

    // Logo pixels always take the non-solid path, recoloured from their own lift above base:
    // letters give f = 1, counters about 0.29. When the logo switch is off nothing changes.
    if (isLogo) {
        solid = false;
        let base = mp_base();
        let letters = mp_logo_letters();
        var g = c0.g;
        if (logoSeam) { g = g0.logoG / max(g0.logo, 1.0); }
        let f = clamp((g - base.g) / max(letters.g - base.g, 0.0001), 0.0, 1.5);
        let user = vec3<f32>(rune_param(37u), rune_param(38u), rune_param(39u));
        cb = base + (user - base) * f * clamp(rune_param(40u), 0.0, 1.0);
    }
    if (isText) {
        solid = false;
        let baseT = mp_base();
        cb = baseT + (textUser - baseT) * textA * clamp(rune_param(45u), 0.0, 1.0);
    }
    let ink = mp_unpack(rune_param(60u));
    let inkA = dots * select(1.0, keep, keep < 0.999);
    if (solid && !smoked) {
        return rune_from_srgb(vec4<f32>(mix(c0, ink, inkA), 1.0));
    }

    var blurPt = max(rune_param(4u), 0.0);
    if (smoked) {
        cls = 1;
        lit = select(0.0, 1.0, keep > 0.999);
        cb = c0;
        blurPt = max(blurPt, 20.0);
    }
    // Cards on the page get a blur of their own, so what they show stays readable over a sharp
    // photo. Text, icons and charts on a card follow it: more card than bare page around them.
    // A bare page pixel or a card's drop shadow never does, so the card's edge stays clean.
    if (!smoked && cls == 1 && rune_param(49u) > blurPt && !isLogo && !isText && !mp_near(c0, mp_base())) {
        let around = g0.card + g1.card + rings[2].card + rings[3].card;
        let bare = g0.bare + g1.bare + rings[2].bare + rings[3].bare;
        if (mp_near(c0, mp_card_fill()) || (shadeK > 0.999 && around >= 4.0 && around > bare)) { blurPt = rune_param(49u); mp_haze = blurPt; }
    }
    let dim = clamp(rune_param(5u), 0.0, 1.0);
    let sigma = uvPt * blurPt;
    var wp = vec3<f32>(0.0, 0.0, 0.0);
    var k = kb;
    var frost = 0.0;
    var rim = 0.0;
    if (cls == 0) {
        // Sidebar, title bar and the gaps between panels: sharp wallpaper, deep tint.
        wp = mp_wall(uv, lo, hi);
        k = kd;
    } else {
        if (cls == 2) { k = kl; }
        rim = mp_rim(edgeAll, edgeUp, cls == 2);
        if (sigma.x > 0.00001) {
            let soft = smoothstep(6.0, 16.0, blurPt) * clamp(rune_param(6u), 0.0, 1.0);
            wp = mp_wall_blur(uv, lo, hi, sigma, soft);
        } else {
            wp = mp_wall(uv, lo, hi);
        }
        frost = mp_matte(blurPt);
        wp = mp_frost(wp, frost, dim);
    }
    // A field or a pressed button inside a menu or the composer (layer 02 on layer 01) belongs to
    // it: see mp_in_field.
    if (cls == 1 && !table && !onMessage && side != 2 && abs(kb - kl) > 0.001 && !isLogo && !isText && g0.bare + g1.bare < 1.0 && c0.g > (mp_base().g + 0.016) * select(1.0, keep, lit < 0.5)) {
        if (mp_in_field(uv, lo, hi, uvPt, select(1.0, keep, lit < 0.5))) { cls = 2; k = kl; }
    }
    // The queued messages follow the composer they stand on.
    if (tray && cls == 1 && side == 0 && !smoked) {
        cls = 2;
        k = kl;
        cb = mp_tray_fill(cb);
    }
    // A lit dialog over the scrim follows the chat, also in front of the right panel.
    // So does a menu that covers the panel's gap keep the composer's glass from one side to the other.
    if (cls != 0 && (side == 1 || (side == 3 && cls != 2)) && (keep > 0.999 || lit < 0.5)) { k = ks; }
    if (side == 2) { k = clamp(rune_param(53u), 0.0, 1.0) * shut; }
    // Signal's light: the page and what floats on it, faintly in the composer, never the side panel.
    var glow = 0.0;
    if (rune_param(54u) > 0.5 && (side == 0 || (side == 3 && cls == 2))) { glow = select(select(0.0, 1.0, cls == 1), 0.35, cls == 2); }
    // Cards in the left sidebar: a step above the sidebar, well below the chat.
    if (cls != 0 && (keep > 0.999 || lit < 0.5) && (abs(kb - kd) > 0.001 || glow > 0.0) && mp_in_sidebar(uv, lo, hi, uvPt, keep)) { k = mix(kd, kb, 0.3); glow = 0.0; }
    // A composer still fading in: from the page's strength to its own.
    if (fade.x > 0.5 && fade.x < 1.5) { k = mix(kb, kl, fade.y); }
    // The wallpaper darkens with everything else behind an open dialog.
    if (lit < 0.5) { k = k * keep; glow = glow * keep; } else if (keep < 0.999) { glow = glow * 0.3; }
    if (smoked) { k = k * 0.3 * smokeW; glow = 0.0; }
    glow = glow * shut;
    if (isLogo) { k = k * clamp(rune_param(41u), 0.0, 1.0); }
    if (isText) { k = k * clamp(rune_param(46u), 0.0, 1.0); }
    let one = vec3<f32>(1.0, 1.0, 1.0);
    // Behind an open dialog k already holds the scrim once: the glass darkens as much as the rest.
    let scrim = select(1.0, sqrt(keep), lit < 0.5);
    var lens = wp * k;
    if (cls == 2 && (side == 0 || side == 3)) { lens = mp_adapt(wp, k, clamp(rune_param(63u), 0.0, 1.0)); }
    var back = lens + mp_satin(frost, rim, k, floor(uv * u_rune.pixel_size)) * scrim;
    if (cls == 0) { back = mp_calm(back); }
    if (glow > 0.0) {
        let light = mp_light(uv);
        back = back * (1.0 - mp_cover * glow);
        back = back + (one - min(back, one)) * light * glow;
    }
    let out3 = mix(clamp(cb + (one - cb) * back, vec3<f32>(0.0, 0.0, 0.0), one), ink, inkA);
    return rune_from_srgb(vec4<f32>(out3, 1.0));
}
`;

// A small stand-in shown while the full shader compiles (seconds, on every launch): the plain
// surfaces and their soft tints take the wallpaper, everything else stays as the host drew it.
// It shares the helpers above, so both agree on colours and on which card is blurred and
// where the logo is; no text key.
const QUICK_SOURCE = SOURCE.slice(0, SOURCE.indexOf("// QUICK-END")) + `
@fragment
fn fs_main(in: RuneShaderIn) -> @location(0) vec4<f32> {
    let uv = in.uv;
    let lo = vec2<f32>(0.5, 0.5) / u_rune.pixel_size;
    let hi = vec2<f32>(1.0, 1.0) - lo;
    if (rune_param(0u) < 0.5) { return rune_sample(uv); }
    mp_keep = 1.0 - mp_scrim(lo);
    let keep = mp_keep;
    let raw = rune_sample_srgb(uv);
    let c0 = mp_over_deep(raw);
    if (keep > 0.999 && mp_is_matte(c0) && mp_matte_on(uv, lo, hi, vec2<f32>(u_rune.scale / u_rune.pixel_size.x, 0.0)) && mp_matte_on(uv, lo, hi, vec2<f32>(0.0, u_rune.scale / u_rune.pixel_size.y))) { return rune_from_srgb(vec4<f32>(c0, 1.0)); }
    if (rune_param(48u) > 0.5 && mp_in_panel(uv, lo, hi, u_rune.scale / u_rune.pixel_size)) { return rune_from_srgb(vec4<f32>(c0, 1.0)); }
    if (keep > 0.999 && mp_stamped(c0, uv, lo, hi)) { return rune_from_srgb(vec4<f32>(c0, 1.0)); }
    let open = mp_open(c0, uv, u_rune.scale / u_rune.pixel_size, lo, hi);
    if (open >= 0.0 && mp_key_part(mp_flat(raw)) <= 0.0) { return mp_open_paint(c0, open, uv, lo, hi, u_rune.scale / u_rune.pixel_size); }
    let inkA = mp_key_part(mp_flat(raw));
    let ink = mp_unpack(rune_param(60u));
    let viewer = mp_viewer(lo, hi, u_rune.scale / u_rune.pixel_size, keep);
    let shut = 1.0 - viewer;
    if (viewer > 0.99) {
        if (inkA > 0.0 && inkA < keep + 0.02) { return rune_from_srgb(vec4<f32>(mix(c0, ink, inkA * keep), 1.0)); }
        return rune_from_srgb(vec4<f32>(mp_flat(raw), 1.0));
    }
    var v = mp_vote(c0, keep);
    if (v.z > 0.5 && keep > 0.999 && mp_in_table(c0, uv, lo, hi, u_rune.scale / u_rune.pixel_size)) { v = vec4<f32>(0.0, 1.0, 0.0, 1.0); }
    let soft = c0 - mp_base();
    let top = max(soft.r, max(soft.g, soft.b));
    let low = min(soft.r, min(soft.g, soft.b));
    var k = 0.0;
    if (v.x > 0.5) { k = rune_param(1u); }
    if (v.y > 0.5) { k = rune_param(2u); }
    if (v.z > 0.5) { k = rune_param(3u); }
    if (v.x + v.y + v.z < 0.5 && low > -0.02 && top < 0.2 && top - low < 0.03) { k = rune_param(2u); }
    // Drop shadows (under Signal's cards, popovers): the surface they fall on, only darker.
    let plain = v.x + v.y + v.z < 0.5;
    if (plain && k <= 0.0001 && mp_shadow(c0) < 0.999) {
        k = select(rune_param(2u), rune_param(1u), mp_shadow_of(c0, mp_deep()) < 0.999 && mp_shadow_of(c0, mp_base()) > 0.999);
    }
    let smoked = mp_smoke_fill(c0, keep);
    if (smoked) { k = rune_param(2u) * 0.3; }
    if (keep > 0.999 && k > 0.0001 && v.x + v.y + v.z < 0.5 && !smoked && mp_media_guard(uv, lo, hi, vec2<f32>(u_rune.scale / u_rune.pixel_size.x, 0.0))) {
        return rune_from_srgb(vec4<f32>(c0, 1.0));
    }
    // Fields and pressed buttons of a menu or the composer take its glass here too, not the chat's: without this the
    // photo stood out in the model picker's search box and chosen row until the full shader was ready.
    if (k > 0.0001 && v.x + v.z < 0.5 && !smoked && c0.g > (mp_base().g + 0.016) * select(1.0, keep, v.w < 0.5) && mp_in_field(uv, lo, hi, u_rune.scale / u_rune.pixel_size, select(1.0, keep, v.w < 0.5))) {
        v = vec4<f32>(0.0, 0.0, 1.0, v.w);
        k = rune_param(3u);
    }
    if (keep < 0.999 && v.w < 0.5) { k = k * keep; }
    // The logo, found and recoloured as the full shader does (same probes, same thresholds).
    var cb = c0;
    var inBox = v.z > 0.5;
    // The tray is the page's own colour with letters on it. BetterUI's board stands in the same place, in colours of
    // its own: with none of that colour, fully opaque, close by it is no tray, or the photo would show
    // through it in stripes. (The page beside the board has the colour, but is one step short of opaque.)
    var pageNear = v.y > 0.5;
    if (!pageNear) {
        let step = u_rune.scale / u_rune.pixel_size;
        for (var i: i32 = 0; i < 16; i = i + 1) {
            let a = f32(i) * 0.78539816;
            let r = select(4.0, 10.0, i > 7);
            let s = rune_sample_srgb(clamp(uv + vec2<f32>(cos(a), sin(a)) * r * step, lo, hi));
            let p = mp_over_deep(s);
            // A hovered message is that colour lifted.
            if (s.a > 0.998 && (mp_near(p, mp_base()) || mp_lift(p, mp_base()))) { pageNear = true; }
        }
    }
    // Nor is there one in the right panel (uniform 7), where a plugin's card may stand above another in the composer's colour.
    let inSide = rune_param(7u) > 0.5 && (1.0 - uv.x) * u_rune.pixel_size.x / u_rune.scale < rune_param(7u) + 4.0;
    if (pageNear && !inSide && keep > 0.999 && raw.a > 0.998 && v.x + v.z < 0.5 && !smoked && rune_param(50u) < 0.5 && mp_in_tray(uv, lo, hi, u_rune.scale / u_rune.pixel_size)) {
        k = rune_param(3u);
        cb = mp_tray_fill(c0);
        inBox = true;
    }
    if (rune_param(36u) > 0.5 && plain && max(c0.r, max(c0.g, c0.b)) < 0.25) {
        let uvPt0 = u_rune.scale / u_rune.pixel_size;
        var touch = 0.0;
        var near = 0.0;
        var bay = 0.0;
        var green = 0.0;
        for (var i: i32 = 0; i < 32; i = i + 1) {
            let n = i / 8;
            var r = lo * 2.83;
            if (n == 1) { r = uvPt0 * 3.5; }
            if (n == 2) { r = uvPt0 * 9.0; }
            if (n == 3) { r = uvPt0 * 20.0; }
            let a = f32(i) * 0.78539816;
            let c = mp_over_deep(rune_sample_srgb(clamp(uv + vec2<f32>(cos(a), sin(a)) * r, lo, hi)));
            let logo = mp_logo_colour(c);
            if (logo && n == 0) { touch += 1.0; green += c.g; }
            if (logo && n == 1) { near += 1.0; }
            // The text above the logo is not in the key colour yet: bright neutral counts for it.
            if (n > 1 && (logo || mp_logo_line(c) || mp_same(c, mp_base(), 0.003) || min(c.r, min(c.g, c.b)) > 0.25)) { bay += 1.0; }
        }
        let own = mp_logo_colour(c0) || mp_logo_line(c0);
        if (touch + near > 8.0 && bay >= 13.0 && (own || touch >= 6.0)) {
            let base = mp_base();
            let g = select(green / max(touch, 1.0), c0.g, own);
            let f = clamp((g - base.g) / max(mp_logo_letters().g - base.g, 0.0001), 0.0, 1.5);
            cb = base + (vec3<f32>(rune_param(37u), rune_param(38u), rune_param(39u)) - base) * f * clamp(rune_param(40u), 0.0, 1.0);
            k = rune_param(2u) * clamp(rune_param(41u), 0.0, 1.0) * select(1.0, keep, keep < 0.999);
        }
    }
    if (k <= 0.0001) { return rune_from_srgb(vec4<f32>(mix(cb, ink, inkA), 1.0)); }
    var wp = mp_wall(uv, lo, hi);
    var frost = 0.0;
    var blurPt = max(rune_param(4u), 0.0);
    let uvPt = u_rune.scale / u_rune.pixel_size;
    if (smoked) { blurPt = max(blurPt, 20.0); }
    if (!smoked && rune_param(49u) > blurPt && mp_near(c0, mp_card_fill())) { blurPt = rune_param(49u); mp_haze = blurPt; }
    var rim = 0.0;
    if (v.x < 0.5) {
        // The same light on the edges as in the full shader, so nothing jumps when that one takes over.
        var edgeAll = vec2<f32>(0.0, 0.0);
        var edgeUp = vec2<f32>(0.0, 0.0);
        for (var i: i32 = 0; i < 8; i = i + 1) {
            let a = f32(i) * 0.78539816;
            let e = mp_edge(mp_over_deep(rune_sample_srgb(clamp(uv + vec2<f32>(cos(a), sin(a)) * 3.5 * uvPt, lo, hi))), keep);
            edgeAll += e;
            if (i > 4) { edgeUp += e; }
        }
        rim = mp_rim(edgeAll, edgeUp, v.z > 0.5);
        if (blurPt > 0.01) {
            let soften = smoothstep(6.0, 16.0, blurPt) * clamp(rune_param(6u), 0.0, 1.0);
            wp = mp_wall_blur(uv, lo, hi, uvPt * blurPt, soften);
        }
        frost = mp_matte(blurPt);
        wp = mp_frost(wp, frost, clamp(rune_param(5u), 0.0, 1.0));
    }
    let one = vec3<f32>(1.0, 1.0, 1.0);
    let scrim = select(1.0, sqrt(keep), keep < 0.999 && v.w < 0.5);
    var lens = wp * k;
    if (inBox) { lens = mp_adapt(wp, k, clamp(rune_param(63u), 0.0, 1.0)); }
    var back = lens + mp_satin(frost, rim, k, floor(uv * u_rune.pixel_size)) * scrim;
    if (v.x > 0.5) { back = mp_calm(back); }
    if (rune_param(54u) > 0.5 && v.x < 0.5 && v.z < 0.5) {
        let light = mp_light(uv);
        back = back * (1.0 - mp_cover * shut);
        back = back + (one - min(back, one)) * light * shut;
    }
    return rune_from_srgb(vec4<f32>(mix(clamp(cb + (one - cb) * back, vec3<f32>(0.0, 0.0, 0.0), one), ink, inkA), 1.0));
}
`;

// Both shaders with the light another plugin draws: WGSL that defines mp_light(uv) and may use mp_unpack,
// mp_grain, mp_haze, mp_cover, rune_param and rune_tex2/3. Without one the page has no light.
// The mark of a picture, for the plugin that draws it: see mp_stamped. No colour moves more than three steps of 255.
const STAMP = `
@fragment
fn fs_main(in: RuneShaderIn) -> @location(0) vec4<f32> {
    let raw = rune_sample(in.uv);
    if (raw.a < 0.999) { return raw; }
    let at = vec2<i32>(floor(in.pos.xy));
    let code = vec3<i32>(2, 1, 0) + vec3<i32>(1, 1, 1) * (at.x + 2 * at.y);
    let c = vec3<i32>(floor(rune_to_srgb(raw).rgb * 255.0 + vec3<f32>(0.5, 0.5, 0.5)));
    // The nearest colour with these last two bits.
    let near = c + ((code - c + vec3<i32>(1, 1, 1)) & vec3<i32>(3, 3, 3)) - vec3<i32>(1, 1, 1);
    let kept = near + select(vec3<i32>(0, 0, 0), vec3<i32>(4, 4, 4), near < vec3<i32>(0, 0, 0)) - select(vec3<i32>(0, 0, 0), vec3<i32>(4, 4, 4), near > vec3<i32>(255, 255, 255));
    return rune_from_srgb(vec4<f32>(vec3<f32>(kept) / 255.0, 1.0));
}
`;

const NO_LIGHT = "fn mp_light(uv: vec2<f32>) -> vec3<f32> { return vec3<f32>(0.0, 0.0, 0.0); }";
function build(light) {
	const code = typeof light === "string" && light !== "" ? light : NO_LIGHT;
	// The host takes 64 KiB at most and the light needs its share: our comments and indents stay here.
	const put = (source) => source.replace(/^[ \t]*\/\/ (?!LIGHT$).*\n/gm, "").split("// LIGHT\n").join(code + "\n").replace(/^[ \t]+/gm, "");
	return { full: put(SOURCE), quick: put(QUICK_SOURCE) };
}

module.exports = { STAMP, build, uniformValues, lightAmount, UNIFORM_FLOATS };
