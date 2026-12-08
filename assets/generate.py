"""Rebuild Sip's Raycast-inspired embedded PNG artwork using the Python standard library."""
from math import hypot, pi, sin
from pathlib import Path
from struct import pack
from zlib import compress, crc32

HERE = Path(__file__).parent


def drop_sdf(x: float, y: float) -> float:
    """Signed distance to a clean, symmetrical architectural water droplet.

    Coordinates are normalized around (0, 0) where the droplet spans roughly
    y in [-0.78, 0.72] and x in [-0.54, 0.54]. Negative values are inside.
    """
    # Bottom circular bowl centered at (0, 0.19) with radius 0.52.
    # Tangent lines rise smoothly to a rounded apex at (0, -0.76).
    cy = 0.19
    r = 0.52
    ay = -0.76

    ax = abs(x)
    # Distance from apex to center is 0.95; sin(theta) = r / d
    dy_ac = cy - ay
    sin_t = r / dy_ac
    cos_t = (1.0 - sin_t * sin_t) ** 0.5
    # Tangent point on the circle
    tx = r * cos_t
    ty = cy - r * sin_t

    # Project point onto the tangent segment from apex (0, ay) to (tx, ty)
    vx, vy = tx, ty - ay
    seg_len2 = vx * vx + vy * vy
    t_proj = ((ax - 0.0) * vx + (y - ay) * vy) / seg_len2

    if t_proj <= 1.0:
        if t_proj <= 0.0:
            # Smoothly rounded sculptural apex
            return hypot(ax, y - (ay + 0.045)) - 0.045
        # Signed distance to the side tangent line (outward normal: (vy, -vx)/len)
        seg_len = seg_len2 ** 0.5
        nx, ny = vy / seg_len, -vx / seg_len
        return (ax - 0.0) * nx + (y - ay) * ny

    # Otherwise distance to the lower circular bowl
    return hypot(ax, y - cy) - r


def squircle_sdf(x: float, y: float, half: float, radius: float) -> float:
    """Signed distance to a macOS-style rounded squircle."""
    dx = max(abs(x) - (half - radius), 0.0)
    dy = max(abs(y) - (half - radius), 0.0)
    return hypot(dx, dy) - radius


def clamp(v: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return lo if v < lo else hi if v > hi else v


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = clamp((x - edge0) / (edge1 - edge0))
    return t * t * (3.0 - 2.0 * t)


def mix(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def blend(bg: tuple[float, float, float, float], fg: tuple[float, float, float, float]) -> tuple[float, float, float, float]:
    br, bg_, bb, ba = bg
    fr, fg_, fb, fa = fg
    out_a = fa + ba * (1.0 - fa)
    if out_a <= 1e-6:
        return (0.0, 0.0, 0.0, 0.0)
    out_r = (fr * fa + br * ba * (1.0 - fa)) / out_a
    out_g = (fg_ * fa + bg_ * ba * (1.0 - fa)) / out_a
    out_b = (fb * fa + bb * ba * (1.0 - fa)) / out_a
    return (out_r, out_g, out_b, out_a)


def png_chunk(tag: bytes, data: bytes) -> bytes:
    return pack(">I", len(data)) + tag + data + pack(">I", crc32(tag + data) & 0xFFFFFFFF)


def write_png(path: Path, size: int, rows: bytearray) -> None:
    ihdr = png_chunk(b"IHDR", pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
    idat = png_chunk(b"IDAT", compress(rows, 9))
    iend = png_chunk(b"IEND", b"")
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + ihdr + idat + iend)


def render_app_icon(name: str, size: int) -> None:
    """Raycast-inspired obsidian hardware squircle with luminous half-filled droplet."""
    rows = bytearray()
    # Soft 2x2 supersampling on 1024px gives ultra-crisp anti-aliased edges quickly
    aa = 2 if size >= 512 else 4
    inv_aa2 = 1.0 / (aa * aa)
    half_box = 0.422  # Standard macOS icon visual margin inside 1024x1024 canvas
    corner_r = 0.19

    for py in range(size):
        rows.append(0)
        for px in range(size):
            sr = sg = sb = sa = 0.0
            for sy in range(aa):
                ny = ((py + (sy + 0.5) / aa) / size) - 0.5
                for sx in range(aa):
                    nx = ((px + (sx + 0.5) / aa) / size) - 0.5

                    # 1. Outer obsidian squircle
                    d_sq = squircle_sdf(nx, ny, half_box, corner_r)
                    pix_step = 1.2 / size
                    mask_sq = smoothstep(pix_step, -pix_step, d_sq)
                    if mask_sq <= 0.0:
                        continue

                    # Subtle warm obsidian-charcoal gradient (#23191b -> #0b090a)
                    v_t = clamp((ny + half_box) / (2.0 * half_box))
                    base_r = mix(36.0, 12.0, v_t)
                    base_g = mix(27.0, 10.0, v_t)
                    base_b = mix(29.0, 11.0, v_t)

                    # Subtle top studio light & Raycast warm crimson ambient underglow
                    top_glow = max(0.0, 1.0 - hypot(nx * 1.4, (ny + 0.36) * 1.5) * 1.35) ** 2
                    bot_glow = max(0.0, 1.0 - hypot(nx * 1.45, (ny - 0.22) * 1.55) * 1.45) ** 2
                    base_r += top_glow * 24.0 + bot_glow * 74.0
                    base_g += top_glow * 20.0 + bot_glow * 14.0
                    base_b += top_glow * 22.0 + bot_glow * 20.0

                    # Crisp 1px inner chamfer rim highlight (subtle rose-silver along top edge)
                    rim_band = smoothstep(-0.008, -0.002, d_sq) * smoothstep(0.001, -0.002, d_sq)
                    rim_weight = mix(0.24, 0.07, v_t)
                    base_r += rim_band * 255.0 * (rim_weight * 1.12)
                    base_g += rim_band * 255.0 * (rim_weight * 0.94)
                    base_b += rim_band * 255.0 * (rim_weight * 0.96)

                    col = (clamp(base_r, 0, 255), clamp(base_g, 0, 255), clamp(base_b, 0, 255), mask_sq)

                    # 2. Geometric precision droplet centered inside squircle
                    scale = 0.34
                    dx = nx / scale
                    dy = (ny - 0.015) / scale
                    d_drop = drop_sdf(dx, dy)

                    # Soft dark drop shadow behind emblem for Raycast depth
                    d_shad = drop_sdf(dx, dy - 0.07)
                    if d_shad < 0.14:
                        shad_a = smoothstep(0.14, -0.02, d_shad) * 0.42 * mask_sq
                        col = blend(col, (0.0, 0.0, 0.0, shad_a))

                    # Droplet outline ring (precision frosted silver-white stroke)
                    stroke_half = 0.068
                    ring_d = abs(d_drop + stroke_half) - stroke_half
                    ring_a = smoothstep(0.012, -0.012, ring_d)
                    if ring_a > 0.0:
                        ring_t = clamp((dy + 0.78) / 1.5)
                        rr = mix(248.0, 198.0, ring_t)
                        rg = mix(250.0, 206.0, ring_t)
                        rb = mix(255.0, 218.0, ring_t)
                        col = blend(col, (rr, rg, rb, ring_a * 0.96 * mask_sq))

                    # Subtle dark translucent glass interior with hairline separation from ring
                    inner_d = d_drop + stroke_half * 2.15
                    inner_a = smoothstep(0.012, -0.012, inner_d)
                    if inner_a > 0.0:
                        # Subtle top-glass sheen
                        sheen = smoothstep(0.25, -0.65, dy) * 0.08
                        col = blend(col, (255.0, 255.0, 255.0, sheen * inner_a * mask_sq))

                        # Precision liquid fill in bottom ~54% with gentle sleek wave horizon
                        wave_y = 0.14 + 0.045 * sin(dx * pi * 1.45 - 0.45)
                        liq_a = smoothstep(0.015, -0.015, wave_y - dy) * inner_a
                        if liq_a > 0.0:
                            liq_t = clamp((dy - wave_y) / 0.62)
                            # Raycast signature coral-red (#ff6363) to deep crimson (#d91b42)
                            lr = mix(255.0, 217.0, liq_t)
                            lg = mix(108.0, 29.0, liq_t)
                            lb = mix(108.0, 68.0, liq_t)
                            # Crisp luminous rose-white meniscus highlight along the wave crest
                            crest = smoothstep(0.055, 0.0, abs(dy - wave_y)) * 0.55
                            lr = mix(lr, 255.0, crest)
                            lg = mix(lg, 232.0, crest)
                            lb = mix(lb, 234.0, crest)
                            col = blend(col, (lr, lg, lb, liq_a * mask_sq))

                    sr += col[0] * col[3]
                    sg += col[1] * col[3]
                    sb += col[2] * col[3]
                    sa += col[3]

            sa *= inv_aa2
            if sa > 1e-6:
                r = round(clamp(sr * inv_aa2 / sa, 0, 255))
                g = round(clamp(sg * inv_aa2 / sa, 0, 255))
                b = round(clamp(sb * inv_aa2 / sa, 0, 255))
            else:
                r = g = b = 0
            rows.extend((r, g, b, round(clamp(sa * 255.0, 0, 255))))

    write_png(HERE / name, size, rows)


def render_tray_mac(name: str, size: int) -> None:
    """Razor-sharp monochrome outline droplet with solid bottom water level (macOS Template)."""
    rows = bytearray()
    aa = 4
    inv_aa2 = 1.0 / (aa * aa)
    scale = 0.47

    for py in range(size):
        rows.append(0)
        for px in range(size):
            alpha_sum = 0.0
            for sy in range(aa):
                ny = ((py + (sy + 0.5) / aa) / size) - 0.5
                for sx in range(aa):
                    nx = ((px + (sx + 0.5) / aa) / size) - 0.5
                    dx = nx / scale
                    dy = (ny - 0.015) / scale
                    d = drop_sdf(dx, dy)

                    # Crisp 1.8px equivalent outline stroke
                    stroke = 0.135
                    ring_a = smoothstep(0.03, -0.03, abs(d + stroke * 0.5) - stroke * 0.5)

                    # Clean liquid fill in lower half (leaving crisp gap below top)
                    inner = smoothstep(0.03, -0.03, d + stroke * 0.9)
                    wave_y = 0.18 + 0.045 * sin(dx * pi * 1.4 - 0.4)
                    fill_a = smoothstep(0.03, -0.03, wave_y - dy) * inner

                    alpha_sum += max(ring_a, fill_a)

            rows.extend((0, 0, 0, round(clamp(alpha_sum * inv_aa2 * 255.0, 0, 255))))

    write_png(HERE / name, size, rows)


if __name__ == "__main__":
    render_tray_mac("tray-mac.png", 36)
    render_app_icon("tray-win.png", 64)
    render_app_icon("app.png", 1024)
