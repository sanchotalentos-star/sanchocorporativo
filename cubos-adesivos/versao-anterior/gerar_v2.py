"""
Gerador de 30 artes em estilo "papel recortado em camadas" (paper-cut)
para adesivos de cubos 40x40 cm.

6 paletas x 5 artes. Cada arte usa uma forma e uma textura diferente.

Saída: JPEG 300 dpi, 4795 x 4795 px = 40,6 x 40,6 cm
(40 x 40 cm + 3 mm de sangria em cada lado).

Uso:
    python3 gerar.py               # gera as 30 artes em alta (pasta alta/)
    python3 gerar.py --preview     # versões pequenas para conferência
    python3 gerar.py --preview 03  # só as artes que começam com "03"
"""
import math
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

DPI = 300
FINAL_MM = 406  # 400 mm + 2 x 3 mm de sangria
FINAL_PX = round(FINAL_MM / 25.4 * DPI)  # 4795

PREVIEW = "--preview" in sys.argv
S = 900 if PREVIEW else FINAL_PX
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                   "preview" if PREVIEW else "alta")
os.makedirs(OUT, exist_ok=True)
MM = 1 / FINAL_MM  # 1 mm em unidades normalizadas


def hx(c):
    c = c.lstrip("#")
    return np.array([int(c[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255


# ---------------------------------------------------------------- paletas
PALETAS = {
    "oceano": ["#173440", "#21414d", "#2e5562", "#466c76", "#6a8c90",
               "#9cb9b4", "#c9d6c4", "#e9d7a8", "#e8c27e", "#d99a55"],
    "terracota": ["#4a2e25", "#6e3b2b", "#8f4a33", "#b25e3f", "#c97a54",
                  "#dc9f78", "#e9c3a2", "#f3dfc8", "#f8eee2"],
    "oliva": ["#55582c", "#6b6e38", "#808346", "#9a9a5e", "#b9ad7e",
              "#d3bf92", "#e3cfa6", "#eedfbf", "#f6ecd6"],
    "salvia": ["#4f7d69", "#6f9a84", "#8fb39c", "#b2ccb5", "#cfdfcb",
               "#e4ecdc", "#f1efe3", "#f0dfa6"],
    "pessego": ["#c9763c", "#d98a4e", "#e59f66", "#efb57f", "#f4c899",
                "#f8d9b4", "#fbe7cf", "#fdf2e3"],
    "marfim": ["#6e5d44", "#7f6c50", "#a49272", "#c4b494", "#dacdb2",
               "#e9e1cd", "#f3eee2", "#faf7ef"],
}


def P(nome, modo="claro"):
    """Ordem das cores: 'escuro'->claro, 'claro'->escuro, 'alterna' contrastes."""
    c = list(PALETAS[nome])
    if modo == "claro":
        return c[::-1]
    if modo == "alterna":
        a, b = c[: (len(c) + 1) // 2], c[(len(c) + 1) // 2:][::-1]
        out = []
        for i in range(max(len(a), len(b))):
            if i < len(a):
                out.append(a[i])
            if i < len(b):
                out.append(b[i])
        return out
    return c


yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
xx /= S
yy /= S


# ---------------------------------------------------------------- utilidades
def blur(a, sigma_px):
    if sigma_px < 0.5:
        return a
    im = Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8), "L")
    im = im.filter(ImageFilter.GaussianBlur(sigma_px))
    return np.asarray(im, np.float32) / 255


def shift(a, dx, dy):
    out = np.zeros_like(a)
    dx, dy = int(round(dx)), int(round(dy))
    h, w = a.shape
    xs, xd = (slice(0, w - dx), slice(dx, w)) if dx >= 0 else (slice(-dx, w), slice(0, w + dx))
    ys, yd = (slice(0, h - dy), slice(dy, h)) if dy >= 0 else (slice(-dy, h), slice(0, h + dy))
    out[yd, xd] = a[ys, xs]
    return out


def ruido(rng, k, aspecto=(1, 1)):
    """Ruído suave (k células) ampliado para S x S, média 0 / desvio ~1."""
    n = rng.standard_normal((max(2, int(k * aspecto[0])), max(2, int(k * aspecto[1])))).astype(np.float32)
    r = np.asarray(Image.fromarray(n, "F").resize((S, S), Image.BICUBIC))
    return r / (r.std() + 1e-6)


class Onda:
    """Soma de senos: curva suave e orgânica."""

    def __init__(self, rng, amp, n=4, fmin=0.4, fmax=2.6):
        self.c = []
        for k in range(n):
            f = rng.uniform(fmin, fmax) * (1 + 0.6 * k)
            a = amp * rng.uniform(0.5, 1.0) / (1 + 0.9 * k)
            self.c.append((f, a, rng.uniform(0, 2 * math.pi)))

    def __call__(self, t, fase=0.0):
        v = 0
        for f, a, p in self.c:
            v = v + a * np.sin(2 * math.pi * f * t + p + fase)
        return v

    def fechada(self, th):
        """Versão periódica em ângulo (frequências inteiras)."""
        v = 0
        for f, a, p in self.c:
            v = v + a * np.sin(max(1, round(f)) * th + p)
        return v


def rot(ang, cx=0.5, cy=0.5):
    a = math.radians(ang)
    u = (xx - cx) * math.cos(a) + (yy - cy) * math.sin(a)
    v = -(xx - cx) * math.sin(a) + (yy - cy) * math.cos(a)
    return u + 0.5, v + 0.5


def polar(cx, cy, esc=(1.0, 1.0)):
    dx, dy = (xx - cx) / esc[0], (yy - cy) / esc[1]
    return np.sqrt(dx * dx + dy * dy), np.arctan2(dy, dx)


def wrap(a):
    return (a + math.pi) % (2 * math.pi) - math.pi


# ---------------------------------------------------------------- texturas
# Cada textura é um multiplicador de brilho (~1.0) aplicado dentro da camada.
def tx_canelado(ang=0, mm=4.0, forca=0.06):
    """Papel canelado / sulcos paralelos."""
    u, _ = rot(ang)
    s = np.abs(np.sin(math.pi * u / (mm * MM)))
    return (1 - forca + forca * 1.6 * s ** 0.5).astype(np.float32)


def tx_pontos(mm=5.0, raio=0.28, forca=0.10, ang=45):
    """Pontilhado em relevo (meio-tom)."""
    u, v = rot(ang)
    p = mm * MM
    du = (u / p) % 1 - 0.5
    dv = (v / p) % 1 - 0.5
    r = np.sqrt(du * du + dv * dv)
    dot = np.clip((raio - r) / 0.06, 0, 1)
    hi = np.clip((raio - np.sqrt((du + 0.06) ** 2 + (dv + 0.06) ** 2)) / 0.06, 0, 1)
    return (1 - forca * dot + 0.6 * forca * hi * (1 - dot * 0.5)).astype(np.float32)


def tx_feltro(rng, forca=0.035):
    """Feltro / papel artesanal com manchas."""
    n = ruido(rng, 40) * 0.6 + ruido(rng, 160) * 0.4
    return (1 + forca * n).astype(np.float32)


def tx_fibras(rng, vertical=False, forca=0.06):
    """Fibras alongadas (papel de linho)."""
    n = ruido(rng, 300, (1, 0.04)) * 0.7 + ruido(rng, 600, (1, 0.02)) * 0.3
    if not vertical:
        n = n.T
    return (1 + forca * n).astype(np.float32)


def tx_tecido(mm=3.0, forca=0.05):
    """Trama de tecido / linho cruzado."""
    p = mm * MM
    a = np.sin(2 * math.pi * xx / p)
    b = np.sin(2 * math.pi * yy / p)
    check = np.sign(np.sin(math.pi * xx / p) * np.sin(math.pi * yy / p))
    w = np.where(check > 0, np.abs(a), np.abs(b))
    return (1 - forca + forca * 1.5 * w).astype(np.float32)


CONTORNO = "contorno"  # linhas gravadas acompanhando a borda da camada


class Tela:
    def __init__(self, fundo, luz=(-0.55, -0.85)):
        self.img = np.ones((S, S, 3), np.float32) * hx(fundo)
        g = 1.0 + 0.05 * (1 - (xx * 0.4 + yy * 0.6))
        self.img *= g[..., None]
        L = np.array(luz, np.float32)
        self.luz = L / np.linalg.norm(L)

    def camada(self, d, cor, tex=None, sombra=1.0, curva=1.0, contorno_mm=6.0):
        """
        d: distância assinada (unid. normalizadas), positivo = dentro.
        Pinta uma folha de papel com sombra projetada, borda iluminada e textura.
        """
        px_full = d * S
        off = 0.008 * S * sombra
        sig = 0.010 * S * sombra
        marg = off + 3.5 * sig + 4
        alc = px_full > -marg
        rows = np.flatnonzero(alc.any(axis=1))
        if rows.size == 0:
            return
        cols = np.flatnonzero(alc.any(axis=0))
        y0, y1, x0, x1 = rows[0], rows[-1] + 1, cols[0], cols[-1] + 1
        sl = (slice(y0, y1), slice(x0, x1))
        px = px_full[sl]
        img = self.img[sl]

        m = np.clip(px + 0.5, 0, 1)
        if sombra > 0:
            ext = int(marg) + 2  # trabalha com folga para a sombra não cortar
            mp = np.pad(m, ext)
            sh = blur(shift(mp, -self.luz[0] * off, -self.luz[1] * off), sig)[ext:-ext, ext:-ext]
            sh2 = blur(mp, 0.003 * S)[ext:-ext, ext:-ext]
            escuro = 0.48 * sh * sombra + 0.22 * sh2 * sombra
            img *= (1 - np.clip(escuro, 0, 0.65) * (1 - m))[..., None]

        c = hx(cor)
        w = 0.018 * S * curva
        dentro = np.clip(px, 0, None)
        e = np.exp(-dentro / max(w, 1))
        gy, gx = np.gradient(px)
        n = np.sqrt(gx * gx + gy * gy) + 1e-9
        lam = -(gx * self.luz[0] + gy * self.luz[1]) / n
        tom = 1 + 0.10 * e * lam + 0.035 * e
        if tex is CONTORNO:
            P_ = contorno_mm * MM * S
            s = 0.5 + 0.5 * np.cos(2 * math.pi * dentro / P_)
            s2 = 0.5 + 0.5 * np.cos(2 * math.pi * (dentro - 0.12 * P_) / P_)
            fade = np.clip(dentro / P_ - 0.5, 0, 1)
            tom = tom * (1 - 0.09 * fade * s ** 10 + 0.04 * fade * s2 ** 10)
        elif tex is not None:
            tom = tom * tex[sl]
        cor_px = c[None, None, :] * tom[..., None]
        self.img[sl] = img * (1 - m[..., None]) + cor_px * m[..., None]

    def textura(self, rng, forca=1.0):
        n1 = rng.standard_normal((S, S)).astype(np.float32)
        h = blur(n1 * 0.18 + 0.5, max(S / 2400, 0.6))
        gy, gx = np.gradient(h)
        rel = -(gx * self.luz[0] + gy * self.luz[1])
        rel = rel / (rel.std() + 1e-6)
        n2 = ruido(rng, 60)
        self.img *= (1 + 0.022 * forca * rel + 0.010 * forca * n2)[..., None]

    def vinheta(self, f=0.10):
        r = np.sqrt((xx - 0.5) ** 2 + (yy - 0.5) ** 2) / 0.707
        self.img *= (1 - f * r ** 2.2)[..., None]

    def salvar(self, nome):
        im = Image.fromarray((np.clip(self.img, 0, 1) * 255).astype(np.uint8), "RGB")
        caminho = os.path.join(OUT, nome + ".jpg")
        im.save(caminho, quality=85 if PREVIEW else 92, dpi=(DPI, DPI),
                subsampling=2 if PREVIEW else 0, optimize=True)
        print("ok", caminho, flush=True)


def tex_de(lista, i):
    """Permite alternar texturas entre camadas."""
    if isinstance(lista, list):
        return lista[i % len(lista)]
    return lista


# ---------------------------------------------------------------- formas
def ondas(t, rng, cores, ang=0.0, de_cima=True, amp=0.06, n=None, var=0.35,
          inicio=0.12, fim=0.92, tex=None, fmin=0.3, fmax=1.5, perfil="seno"):
    """Camadas onduladas paralelas. perfil: 'seno', 'zigue' (pontas), 'chama'."""
    u, v = rot(ang)
    n = n or len(cores)
    base = Onda(rng, amp, fmin=fmin, fmax=fmax)
    pos = np.linspace(inicio, fim, n) + rng.uniform(-0.02, 0.02, n)
    if not de_cima:
        pos = pos[::-1]
    f0 = rng.uniform(2.5, 4.5)
    for i in range(n):
        own = Onda(rng, amp * var, n=3, fmin=0.4, fmax=1.8)
        c = pos[i] + base(u, 0.25 * i) * rng.uniform(0.75, 1.15) + own(u)
        if perfil == "zigue":
            ph = rng.uniform(0, 1)
            tri = np.abs(((u * f0 + ph) % 1) - 0.5) * 2  # 0..1 triangular
            c = c + amp * 1.4 * (tri - 0.5) * (1 if de_cima else -1)
        d = (v - c) if de_cima else (c - v)
        t.camada(d, cores[i % len(cores)], tex=tex_de(tex, i))


def chamas(t, rng, cores, n=None, tex=None, altura=(0.15, 0.85), pontas=(4, 8), amp=0.22):
    """Línguas de fogo / capim alto subindo da base."""
    n = n or len(cores)
    pos = np.linspace(altura[0], altura[1], n)
    for i in range(n):
        f = rng.uniform(*pontas)
        p = rng.uniform(0, 1)
        sway = Onda(rng, 0.035, n=2, fmin=1.0, fmax=2.5)
        x = xx + sway(yy) * (1 - yy)
        lingua = np.abs(np.sin(math.pi * (f * x + p)))  # 0 nas pontas
        a = amp * rng.uniform(0.7, 1.2)
        topo = pos[i] + a * lingua ** 0.7 - a * 0.5 + Onda(rng, 0.03, n=2)(x)
        t.camada(yy - topo, cores[i % len(cores)], tex=tex_de(tex, i))


def montanhas(t, rng, cores, n=None, tex=None, inicio=0.25, fim=0.92):
    """Cordilheira de picos pontudos, camada sobre camada."""
    n = n or len(cores)
    pos = np.linspace(inicio, fim, n)
    for i in range(n):
        picos = rng.integers(2, 5)
        alt = 0
        for k in range(picos):
            px_ = rng.uniform(-0.1, 1.1)
            larg = rng.uniform(0.18, 0.4)
            h = rng.uniform(0.10, 0.25)
            alt = np.maximum(alt, h * np.clip(1 - np.abs(xx - px_) / larg, 0, 1) ** rng.uniform(1.0, 1.4))
        topo = pos[i] - alt + Onda(rng, 0.008, n=3, fmin=3, fmax=8)(xx)
        t.camada(yy - topo, cores[i % len(cores)], tex=tex_de(tex, i))


def fitas(t, rng, cores, ang=0.0, n=9, amp=0.07, larg=(0.05, 0.11), seda=False,
          tex=None, fmin=0.5, fmax=1.6, aleatorio=False):
    """Fitas sinuosas empilhadas."""
    u, v = rot(ang)
    base = Onda(rng, amp, fmin=fmin, fmax=fmax)
    centros = np.sort(rng.uniform(-0.05, 1.05, n))
    for i in range(n):
        own = Onda(rng, amp * 0.3, n=2, fmin=0.4, fmax=1.4)
        c = centros[i] + base(u, 0.15 * i) + own(u)
        w = rng.uniform(*larg) * (1 + 0.25 * np.sin(2 * math.pi * rng.uniform(0.3, 1.2) * u + i))
        d = w / 2 - np.abs(v - c)
        cor = cores[rng.integers(len(cores))] if (seda or aleatorio) else cores[i % len(cores)]
        t.camada(d, cor, tex=tex_de(tex, i), curva=3.5 if seda else 1.0)
        if seda:
            m = np.clip(d * S + 0.5, 0, 1)
            s = np.sin(np.clip((v - c) / (w / 2 + 1e-6), -1, 1) * math.pi / 2)
            t.img *= (1 + m * (0.10 * s - 0.04 * (1 - np.abs(s))))[..., None]


def moldura(t, rng, cores, cx=0.5, cy=0.5, n=None, rmin=0.16, rmax=0.75, esc=(1.25, 0.85), tex=None):
    """Portal: recorte central em camadas."""
    n = n or len(cores)
    r, th = polar(cx, cy, esc)
    raios = np.linspace(rmin, rmax, n)
    for i in range(n):
        R = raios[i] + Onda(rng, 0.035 + 0.02 * i / n, n=4, fmin=1, fmax=3).fechada(th)
        t.camada(r - R, cores[i % len(cores)], tex=tex_de(tex, i))


def picos(t, rng, cores, centros, n=None, rmax=0.8, rmin=0.06, tex=None):
    """Topografia com vários picos (curvas de nível que se fundem)."""
    n = n or len(cores)
    pol = [polar(cx, cy, e) for cx, cy, e in centros]
    ondas_ = [[Onda(rng, 1, n=4, fmin=1, fmax=4) for _ in range(n)] for _ in centros]
    raios = np.linspace(rmax, rmin, n)
    for i in range(n):
        d = None
        for j, (r, th) in enumerate(pol):
            esc_r = raios[i] * (1 - 0.25 * j)
            R = esc_r + (0.04 * esc_r / rmax + 0.01) * ondas_[j][i].fechada(th)
            dj = R - r
            d = dj if d is None else np.maximum(d, dj)
        t.camada(d, cores[i % len(cores)], tex=tex_de(tex, i))


def espiral(t, rng, cores, cx=0.5, cy=0.5, bracos=3, torcao=2.2, n=None, tex=None, miolo=None):
    """Redemoinho: braços em espiral empilhados."""
    n = n or len(cores)
    r, th = polar(cx, cy)
    f = th + torcao * np.log(r + 0.02)
    slant = math.sqrt(1 + torcao * torcao)
    for i in range(n):
        larg = math.pi / bracos * (0.95 - 0.75 * i / max(n - 1, 1))
        fase = i * 0.32
        ang = np.abs(wrap(bracos * (f - fase))) / bracos
        borda = Onda(rng, 0.015, n=2, fmin=1, fmax=3)(r)
        d = (larg - ang) * r / slant + borda
        t.camada(d, cores[i % len(cores)], tex=tex_de(tex, i))
    miolo = miolo or cores[-1]
    rr = rng.uniform(0.05, 0.08)
    t.camada(rr - r, miolo, tex=tex_de(tex, n))
    t.camada(rr * 0.5 - r, cores[0], tex=tex_de(tex, n + 1))


def bolhas(t, rng, cores, qtd=8, aneis=4, rmin=0.08, rmax=0.30, tex=None):
    """Círculos sobrepostos, cada um com anéis concêntricos."""
    bs = []
    g = math.ceil(math.sqrt(qtd))
    cel = rng.permutation(g * g)[:qtd]
    for c in cel:  # grade com variação: espalha pelo quadro todo
        gx, gy = c % g, c // g
        bs.append(((gx + rng.uniform(0.15, 0.85)) / g * 1.1 - 0.05,
                   (gy + rng.uniform(0.15, 0.85)) / g * 1.1 - 0.05, rng.uniform(rmin, rmax)))
    bs.sort(key=lambda b: -b[2])
    k = 0
    for cx, cy, R in bs:
        r, th = polar(cx, cy)
        o = Onda(rng, 0.012, n=3, fmin=2, fmax=5)
        for a in range(aneis):
            Ra = R * (1 - a / aneis * 0.85)
            t.camada(Ra + o.fechada(th) * Ra / R - r, cores[k % len(cores)], tex=tex_de(tex, k),
                     sombra=0.9)
            k += 1


def arcos(t, rng, cores, grupos, tex=None, larg=0.045):
    """Arcos concêntricos (arco-íris) partindo de bordas."""
    k = 0
    for cx, cy, R0, nan in grupos:
        r, th = polar(cx, cy)
        for a in range(nan):
            R = R0 - a * larg * rng.uniform(0.8, 1.3)
            if R <= 0.01:
                break
            t.camada(R - r, cores[k % len(cores)], tex=tex_de(tex, k))
            k += 1


def leque(t, rng, cores, cx=0.0, cy=1.0, n=None, a0=-90, a1=0, tex=None):
    """Leque de pétalas/raios abrindo de um canto."""
    n = n or len(cores)
    r, th = polar(cx, cy)
    th = np.degrees(th)
    lims = np.linspace(a0, a1, n + 1)[:-1]
    for i in range(n):
        borda = Onda(rng, 3.5, n=3, fmin=1.0, fmax=3)(r)  # graus
        d = np.radians(th - (lims[i] + borda)) * r
        if a0 > a1:
            d = -d
        t.camada(d, cores[i % len(cores)], tex=tex_de(tex, i))


def escamas(t, rng, cores, linhas=7, por_linha=4.5, tex=None, onda=0.02):
    """Escamas / telhas em arco, fileira sobre fileira."""
    sp = 1 / por_linha
    R = sp * 0.62
    ys = np.linspace(-0.05, 1.05, linhas)
    o = Onda(rng, onda, n=2, fmin=0.5, fmax=1.5)
    for j, y0 in enumerate(ys):
        off = (j % 2) * sp / 2
        xw = xx + o(yy)
        dx = ((xw - off) % sp) - sp / 2
        dist = np.sqrt(dx * dx + (yy - y0) ** 2)
        d = np.maximum(yy - y0, R - dist)
        t.camada(d, cores[j % len(cores)], tex=tex_de(tex, j), sombra=1.1)


def seixos(t, rng, cores, qtd=9, tex=None, aneis=3):
    """Pedras empilhadas soltas pela superfície."""
    k = 0
    tent = 0
    pts = []
    while len(pts) < qtd and tent < 500:
        tent += 1
        cx, cy, R = rng.uniform(0.0, 1.0), rng.uniform(0.0, 1.0), rng.uniform(0.09, 0.19)
        if all(math.hypot(cx - a, cy - b) > (R + c) * 0.85 for a, b, c in pts):
            pts.append((cx, cy, R))
    for cx, cy, R in pts:
        e = rng.uniform(0.75, 1.3)
        ang = rng.uniform(0, 180)
        u, v = rot(ang, cx, cy)
        r = np.sqrt(((u - 0.5) / e) ** 2 + ((v - 0.5) * e) ** 2)
        th = np.arctan2(v - 0.5, u - 0.5)
        o = Onda(rng, 0.10, n=3, fmin=1, fmax=3)
        for a in range(aneis):
            Ra = R * (1 - 0.28 * a)
            dx_ = 0.012 * a
            ra = np.sqrt(((u - 0.5 + dx_) / e) ** 2 + ((v - 0.5 + dx_) * e) ** 2)
            t.camada(Ra * (1 + o.fechada(th)) - ra, cores[k % len(cores)], tex=tex_de(tex, k), sombra=1.2)
            k += 1


def canyon(t, rng, cores, ang=0.0, n=None, tex=None, wmin=0.03, wmax=0.42):
    """Fenda/rio: camadas se abrindo dos dois lados de um caminho central."""
    n = n or len(cores)
    u, v = rot(ang)
    centro = 0.5 + Onda(rng, 0.10, n=3, fmin=0.4, fmax=1.3)(u)
    ws = np.linspace(wmin, wmax, n)
    for i in range(n):
        o1 = Onda(rng, 0.03, n=3, fmin=0.6, fmax=2.5)
        o2 = Onda(rng, 0.03, n=3, fmin=0.6, fmax=2.5)
        sup = centro - ws[i] + o1(u)
        inf = centro + ws[i] + o2(u)
        d = np.maximum(sup - v, v - inf)
        t.camada(d, cores[i % len(cores)], tex=tex_de(tex, i))


def flor(t, rng, cores, cx=0.5, cy=0.5, n=None, rmax=0.75, rmin=0.08, tex=None):
    """Mandala de pétalas em camadas."""
    n = n or len(cores)
    r, th = polar(cx, cy)
    raios = np.linspace(rmax, rmin, n)
    for i in range(n):
        pet = int(rng.choice([5, 6, 7, 8, 9, 10, 12]))
        rot_ = rng.uniform(0, 2 * math.pi)
        forma = np.abs(np.cos(pet * (th + rot_) / 2)) ** rng.uniform(0.5, 1.5)
        R = raios[i] * (0.72 + 0.28 * forma)
        t.camada(R - r, cores[i % len(cores)], tex=tex_de(tex, i))


def ondulacao(t, rng, cores, cx, cy, n=12, rmax=1.5, rmin=0.1, tex=None, distorcao=0.05):
    """Ondulação de gota d'água vinda de fora do quadro."""
    r, th = polar(cx, cy)
    o = Onda(rng, distorcao, n=3, fmin=2, fmax=6)
    rr = r + o.fechada(th) + Onda(rng, distorcao * 0.6, n=2, fmin=1, fmax=3)(r)
    raios = np.linspace(rmax, rmin, n)
    for i in range(n):
        t.camada(raios[i] - rr, cores[i % len(cores)], tex=tex_de(tex, i))


def circulo(t, cx, cy, r, cor, tex=None):
    rr, _ = polar(cx, cy)
    t.camada(r - rr, cor, sombra=0.8, tex=tex)


def folha(t, cx, cy, comp, larg, ang, cor, tex=None):
    a = math.radians(ang)
    u = (xx - cx) * math.cos(a) + (yy - cy) * math.sin(a)
    v = -(xx - cx) * math.sin(a) + (yy - cy) * math.cos(a)
    tt = np.clip(u / comp, -1, 1)
    w = larg * np.sqrt(np.clip(1 - tt * tt, 0, 1)) * (1 - 0.35 * tt)
    d = np.minimum(w - np.abs(v), comp - np.abs(u))
    t.camada(d, cor, sombra=0.7, curva=0.5, tex=tex)


def paisagem(t, rng, cores, sol, tex=None, folhas=None):
    """Colinas em camadas com sol e folhas."""
    sx, sy = rng.uniform(0.25, 0.75), rng.uniform(0.14, 0.24)
    circulo(t, sx, sy, 0.085, sol, tex=CONTORNO)
    folhas = folhas or cores[:4]
    for k in range(rng.integers(4, 7)):
        fx = rng.uniform(0.06, 0.94)
        if abs(fx - sx) < 0.15:
            fx = (fx + 0.35) % 0.9 + 0.05
        folha(t, fx, rng.uniform(0.12, 0.40), rng.uniform(0.04, 0.07),
              rng.uniform(0.02, 0.03), rng.uniform(-115, -65), folhas[rng.integers(len(folhas))])
    pos = np.linspace(0.40, 0.95, len(cores))
    for i, c in enumerate(cores):
        o = Onda(rng, 0.07, n=3, fmin=0.6, fmax=2.0)
        t.camada(yy - (pos[i] + o(xx)), c, tex=tex_de(tex, i))


# ---------------------------------------------------------------- 30 artes
ARTES = []


def reg(nome):
    def deco(f):
        ARTES.append((nome, f))
        return f
    return deco


# ===== Coleção 1 — OCEANO (teal + ocre)
@reg("01_oceano_mare_alta")
def _(rng):
    t = Tela("#e9e4d6")
    ondas(t, rng, P("oceano", "claro"), ang=-12, amp=0.13, fmin=0.5, fmax=1.3, var=0.25,
          inicio=0.04, fim=0.96, tex=CONTORNO)
    return t

@reg("02_oceano_redemoinho")
def _(rng):
    t = Tela("#173440")
    espiral(t, rng, P("oceano", "alterna")[:8], cx=0.42, cy=0.55, bracos=3, torcao=2.4,
            tex=tx_canelado(30, 4.5), miolo="#e8c27e")
    return t

@reg("03_oceano_bolhas")
def _(rng):
    t = Tela("#21414d")
    bolhas(t, rng, P("oceano", "alterna"), qtd=7, aneis=4, rmin=0.10, rmax=0.32, tex=tx_pontos(5))
    return t

@reg("04_oceano_algas")
def _(rng):
    t = Tela("#e9d7a8")
    chamas(t, rng, P("oceano", "claro")[2:], tex=tx_fibras(rng, vertical=True), altura=(0.05, 0.75),
           pontas=(2.5, 5), amp=0.30)
    return t

@reg("05_oceano_escamas")
def _(rng):
    t = Tela("#173440")
    escamas(t, rng, P("oceano", "escuro"), linhas=9, por_linha=4, tex=tx_feltro(rng), onda=0.03)
    return t

# ===== Coleção 2 — TERRACOTA
@reg("06_terracota_arco_iris")
def _(rng):
    t = Tela("#f8eee2")
    arcos(t, rng, P("terracota", "escuro")[:8],
          [(0.0, 1.0, 0.95, 9), (1.0, 0.05, 0.55, 6)], tex=tx_canelado(90, 3.5), larg=0.07)
    return t

@reg("07_terracota_cordilheira")
def _(rng):
    t = Tela("#f3dfc8")
    montanhas(t, rng, P("terracota", "claro")[1:], tex=tx_fibras(rng), inicio=0.30, fim=1.0)
    circulo(t, 0.72, 0.18, 0.08, "#b25e3f", tex=CONTORNO)
    return t

@reg("08_terracota_leque")
def _(rng):
    t = Tela("#f8eee2")
    leque(t, rng, P("terracota", "alterna"), cx=1.05, cy=1.05, a0=-185, a1=-80, tex=CONTORNO)
    return t

@reg("09_terracota_pedras")
def _(rng):
    t = Tela("#e9c3a2")
    seixos(t, rng, P("terracota", "alterna")[:8], qtd=9, aneis=3, tex=tx_feltro(rng, 0.05))
    return t

@reg("10_terracota_trama")
def _(rng):
    t = Tela("#f3dfc8")
    fitas(t, rng, P("terracota", "escuro")[:7], ang=35, n=7, amp=0.09, larg=(0.06, 0.10),
          tex=tx_tecido(3))
    fitas(t, rng, P("terracota", "alterna"), ang=-50, n=7, amp=0.12, larg=(0.05, 0.09),
          tex=tx_tecido(3), aleatorio=True)
    return t

# ===== Coleção 3 — OLIVA e AREIA
@reg("11_oliva_desfiladeiro")
def _(rng):
    t = Tela("#f6ecd6")
    canyon(t, rng, P("oliva", "claro"), ang=-30, tex=tx_fibras(rng), wmin=0.02, wmax=0.55)
    return t

@reg("12_oliva_mandala")
def _(rng):
    t = Tela("#55582c")
    flor(t, rng, P("oliva", "alterna"), rmax=0.78, rmin=0.07, tex=CONTORNO)
    return t

@reg("13_oliva_dois_picos")
def _(rng):
    t = Tela("#55582c")
    picos(t, rng, P("oliva", "escuro")[1:], [(0.30, 0.35, (1.2, 0.9)), (0.72, 0.70, (1.0, 1.1))],
          rmax=0.75, tex=tx_canelado(-20, 4))
    return t

@reg("14_oliva_zigue_zague")
def _(rng):
    t = Tela("#f6ecd6")
    ondas(t, rng, P("oliva", "alterna"), ang=-8, amp=0.07, perfil="zigue", inicio=0.06, fim=0.96,
          tex=tx_pontos(4.5, forca=0.08))
    return t

@reg("15_oliva_gota")
def _(rng):
    t = Tela("#55582c")
    ondulacao(t, rng, P("oliva", "escuro") + P("oliva", "claro")[1:5], cx=-0.15, cy=1.15, n=13,
              rmax=1.65, rmin=0.15, tex=tx_feltro(rng))
    return t

# ===== Coleção 4 — SÁLVIA
@reg("16_salvia_paisagem")
def _(rng):
    t = Tela("#f6f3ea")
    paisagem(t, rng, P("salvia", "claro")[1:], sol="#f0dfa6", tex=tx_fibras(rng, forca=0.04))
    return t

@reg("17_salvia_bolhas")
def _(rng):
    t = Tela("#f1efe3")
    bolhas(t, rng, P("salvia", "alterna")[:7], qtd=6, aneis=5, rmin=0.14, rmax=0.36, tex=CONTORNO)
    return t

@reg("18_salvia_vortice")
def _(rng):
    t = Tela("#4f7d69")
    espiral(t, rng, P("salvia", "claro")[1:7], cx=0.58, cy=0.45, bracos=5, torcao=-1.6,
            tex=tx_fibras(rng), miolo="#f0dfa6")
    return t

@reg("19_salvia_arcos")
def _(rng):
    t = Tela("#f1efe3")
    arcos(t, rng, P("salvia", "alterna")[:7],
          [(0.5, 1.08, 0.75, 9), (0.0, 0.0, 0.42, 6), (1.0, 0.25, 0.30, 5)], tex=tx_tecido(3.5), larg=0.065)
    return t

@reg("20_salvia_capim")
def _(rng):
    t = Tela("#f6f3ea")
    circulo(t, 0.30, 0.22, 0.10, "#f0dfa6", tex=CONTORNO)
    chamas(t, rng, P("salvia", "claro")[1:], tex=tx_canelado(90, 3), altura=(0.25, 0.95),
           pontas=(6, 11), amp=0.20)
    return t

# ===== Coleção 5 — PÊSSEGO
@reg("21_pessego_portal")
def _(rng):
    t = Tela("#fdf2e3")
    moldura(t, rng, P("pessego", "claro"), rmin=0.12, rmax=0.85, esc=(1.35, 0.85), tex=CONTORNO)
    return t

@reg("22_pessego_flor")
def _(rng):
    t = Tela("#fdf2e3")
    flor(t, rng, P("pessego", "escuro"), cx=0.62, cy=0.40, rmax=0.85, rmin=0.06, tex=tx_pontos(5.5))
    return t

@reg("23_pessego_ondulacao")
def _(rng):
    t = Tela("#c9763c")
    ondulacao(t, rng, P("pessego", "alterna") + P("pessego", "alterna")[:4], cx=1.15, cy=-0.1, n=12,
              rmax=1.6, rmin=0.12, tex=tx_canelado(-45, 4), distorcao=0.07)
    return t

@reg("24_pessego_leque")
def _(rng):
    t = Tela("#fdf2e3")
    leque(t, rng, P("pessego", "escuro") + P("pessego", "escuro")[:3], cx=-0.05, cy=-0.05,
          a0=-5, a1=95, tex=tx_feltro(rng))
    return t

@reg("25_pessego_correnteza")
def _(rng):
    t = Tela("#fbe7cf")
    fitas(t, rng, P("pessego", "alterna"), ang=-25, n=14, amp=0.15, larg=(0.04, 0.10),
          fmin=0.8, fmax=1.8, tex=tx_fibras(rng), aleatorio=True)
    return t

# ===== Coleção 6 — MARFIM / SEDA
@reg("26_marfim_seda")
def _(rng):
    t = Tela("#efe8d9")
    fitas(t, rng, P("marfim", "escuro")[2:], ang=-35, n=16, larg=(0.06, 0.13), seda=True)
    return t

@reg("27_marfim_escamas")
def _(rng):
    t = Tela("#faf7ef")
    escamas(t, rng, P("marfim", "claro"), linhas=11, por_linha=6, tex=CONTORNO, onda=0.04)
    return t

@reg("28_marfim_fenda")
def _(rng):
    t = Tela("#6e5d44")
    canyon(t, rng, P("marfim", "escuro"), ang=70, tex=tx_tecido(2.5), wmin=0.02, wmax=0.50)
    return t

@reg("29_marfim_seixos")
def _(rng):
    t = Tela("#f3eee2")
    seixos(t, rng, P("marfim", "alterna"), qtd=12, aneis=3, tex=tx_pontos(4))
    return t

@reg("30_marfim_dunas")
def _(rng):
    t = Tela("#faf7ef")
    montanhas(t, rng, P("marfim", "claro"), tex=tx_canelado(10, 3), inicio=0.15, fim=0.98)
    return t


if __name__ == "__main__":
    so = [a for a in sys.argv[1:] if not a.startswith("--")]
    for i, (nome, f) in enumerate(ARTES):
        if so and not any(nome.startswith(s) for s in so):
            continue
        rng = np.random.default_rng(2000 + i)
        t = f(rng)
        t.textura(rng, 0.8)
        t.vinheta()
        t.salvar(nome)
