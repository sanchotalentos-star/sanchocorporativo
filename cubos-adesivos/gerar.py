"""
Gerador de 30 artes em estilo "papel recortado em camadas" (paper-cut)
para adesivos de cubos 40x40 cm.

Saída: JPEG 300 dpi, 4795 x 4795 px = 40,6 x 40,6 cm
(40 x 40 cm + 3 mm de sangria em cada lado).

Uso:
    python3 gerar.py            # gera as 30 artes em alta
    python3 gerar.py --preview  # gera versões pequenas para conferência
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
    "salvia": ["#5d8a76", "#76a08a", "#93b8a0", "#b2ccb5", "#cfdfcb",
               "#e4ecdc", "#f1efe3", "#f6f3ea"],
    "pessego": ["#d98a4e", "#e59f66", "#efb57f", "#f4c899", "#f8d9b4",
                "#fbe7cf", "#fdf2e3"],
    "marfim": ["#7f6c50", "#a49272", "#c4b494", "#dacdb2", "#e9e1cd",
               "#f3eee2", "#faf7ef"],
}
FUNDOS = {
    "oceano": "#e9e4d6", "terracota": "#f2ede6", "oliva": "#f4ead6",
    "salvia": "#f3f1ea", "pessego": "#fdf3e4", "marfim": "#f7f3ea",
}

# coordenadas normalizadas 0..1
yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
xx /= S
yy /= S


# ---------------------------------------------------------------- utilidades
def blur(a, sigma_px):
    """Desfoque gaussiano de um array float 0..1 via Pillow."""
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


class Onda:
    """Soma de senos: curva suave e orgânica."""

    def __init__(self, rng, amp, n=4, fmin=0.4, fmax=2.6):
        self.c = []
        for k in range(n):
            f = rng.uniform(fmin, fmax) * (1 + 0.6 * k)
            a = amp * rng.uniform(0.5, 1.0) / (1 + 0.9 * k)
            self.c.append((f, a, rng.uniform(0, 2 * math.pi)))

    def __call__(self, t, extra_phase=0.0):
        v = 0
        for f, a, p in self.c:
            v = v + a * np.sin(2 * math.pi * f * t + p + extra_phase)
        return v


class Tela:
    def __init__(self, fundo, luz=(-0.55, -0.85)):
        self.img = np.ones((S, S, 3), np.float32) * hx(fundo)
        # leve gradiente de luz no fundo
        g = 1.0 + 0.05 * (1 - (xx * 0.4 + yy * 0.6))
        self.img *= g[..., None]
        L = np.array(luz, np.float32)
        self.luz = L / np.linalg.norm(L)

    def camada(self, d, cor, sombra=1.0, curva=1.0, profundo=None):
        """
        d: distância assinada (unidades normalizadas) - positivo = dentro.
        Pinta uma folha de papel com sombra projetada e borda iluminada.
        """
        px = d * S
        m = np.clip(px + 0.5, 0, 1)  # máscara com antialias
        # sombra projetada (luz vindo de cima/esquerda)
        off = 0.008 * S * sombra
        sig = 0.010 * S * sombra
        sh = blur(shift(m, -self.luz[0] * off, -self.luz[1] * off), sig)
        sh2 = blur(m, 0.003 * S)  # sombra de contato
        escuro = 0.48 * sh * sombra + 0.22 * sh2 * sombra
        self.img *= (1 - np.clip(escuro, 0, 0.6) * (1 - m))[..., None]

        c = hx(cor)
        # relevo: borda levemente curvada -> luz/sombra conforme normal
        w = 0.018 * S * curva
        e = np.exp(-np.clip(px, 0, None) / max(w, 1))
        # normal aproximada pelo gradiente de d
        gy, gx = np.gradient(d)
        n = np.sqrt(gx * gx + gy * gy) + 1e-9
        lam = -(gx * self.luz[0] + gy * self.luz[1]) / n  # -1..1
        tom = 1 + 0.10 * e * lam + 0.035 * e
        if profundo is not None:  # escurece afastando-se da borda
            tom = tom * (1 - profundo * (1 - np.exp(-np.clip(px, 0, None) / (0.12 * S))))
        cor_px = c[None, None, :] * tom[..., None]
        self.img = self.img * (1 - m[..., None]) + cor_px * m[..., None]

    def textura(self, rng, forca=1.0):
        # grão de papel: relevo fino iluminado
        n1 = rng.standard_normal((S, S)).astype(np.float32)
        h = blur(n1 * 0.18 + 0.5, max(S / 2400, 0.6))
        gy, gx = np.gradient(h)
        rel = -(gx * self.luz[0] + gy * self.luz[1])
        rel = rel / (rel.std() + 1e-6)
        # manchas suaves de fibra
        k = max(S // 60, 4)
        n2 = rng.standard_normal((k, k)).astype(np.float32)
        n2 = np.asarray(Image.fromarray(n2, "F").resize((S, S), Image.BICUBIC))
        self.img *= (1 + 0.022 * forca * rel + 0.012 * forca * n2)[..., None]

    def vinheta(self, f=0.10):
        r = np.sqrt((xx - 0.5) ** 2 + (yy - 0.5) ** 2) / 0.707
        self.img *= (1 - f * r ** 2.2)[..., None]

    def salvar(self, nome):
        im = Image.fromarray((np.clip(self.img, 0, 1) * 255).astype(np.uint8), "RGB")
        caminho = os.path.join(OUT, nome + ".jpg")
        im.save(caminho, quality=92 if not PREVIEW else 85, dpi=(DPI, DPI),
                subsampling=0 if not PREVIEW else 2, optimize=True)
        print("ok", caminho)


# ---------------------------------------------------------------- composições
def rot(ang):
    a = math.radians(ang)
    u = (xx - 0.5) * math.cos(a) + (yy - 0.5) * math.sin(a)
    v = -(xx - 0.5) * math.sin(a) + (yy - 0.5) * math.cos(a)
    return u + 0.5, v + 0.5


def ondas(t, rng, cores, ang=0.0, de_cima=True, amp=0.06, n=None, var=0.35,
          inicio=0.12, fim=0.92):
    """Camadas onduladas paralelas (refs 2 e 3)."""
    u, v = rot(ang)
    n = n or len(cores)
    base = Onda(rng, amp, fmin=0.3, fmax=1.5)
    pos = np.linspace(inicio, fim, n)
    pos += rng.uniform(-0.02, 0.02, n)
    if not de_cima:
        pos = pos[::-1]
    for i in range(n):
        own = Onda(rng, amp * var, n=3, fmin=0.4, fmax=1.8)
        curva = pos[i] + base(u, 0.25 * i) * rng.uniform(0.75, 1.15) + own(u)
        d = (v - curva) if de_cima else (curva - v)
        t.camada(d, cores[i % len(cores)])


def fitas(t, rng, cores, ang=0.0, n=9, amp=0.07, larg=(0.05, 0.11), seda=False):
    """Fitas sinuosas empilhadas (ref 2) / seda (ref 6)."""
    u, v = rot(ang)
    base = Onda(rng, amp, fmin=0.5, fmax=1.6)
    centros = np.sort(rng.uniform(-0.05, 1.05, n))
    for i in range(n):
        own = Onda(rng, amp * 0.3, n=2, fmin=0.4, fmax=1.4)
        c = centros[i] + base(u, 0.15 * i) + own(u)
        w = rng.uniform(*larg) * (1 + 0.25 * np.sin(2 * math.pi * rng.uniform(0.3, 1.2) * u + i))
        d = w / 2 - np.abs(v - c)
        t.camada(d, cores[rng.integers(len(cores))] if seda else cores[i % len(cores)],
                 curva=3.5 if seda else 1.0, profundo=0.0)
        if seda:  # brilho acetinado ao longo da fita
            px = np.clip(d * S, 0, None)
            m = np.clip(d * S + 0.5, 0, 1)
            s = np.sin(np.clip((v - c) / (w / 2 + 1e-6), -1, 1) * math.pi / 2)
            t.img *= (1 + m * (0.10 * s - 0.04 * (1 - np.abs(s))))[..., None]


def blob_raio(rng, r0, amp, th):
    o = Onda(rng, amp, n=4, fmin=1, fmax=3)
    # frequências inteiras para fechar o contorno
    v = 0
    for f, a, p in o.c:
        v = v + a * np.sin(round(f) * th + p)
    return r0 + v


def moldura(t, rng, cores, cx=0.5, cy=0.5, n=None, rmin=0.16, rmax=0.75, esc=(1.25, 0.85)):
    """Recorte central em camadas, como janela (ref 5)."""
    n = n or len(cores)
    dx, dy = (xx - cx) / esc[0], (yy - cy) / esc[1]
    r = np.sqrt(dx * dx + dy * dy)
    th = np.arctan2(dy, dx)
    raios = np.linspace(rmin, rmax, n)
    # desenha de trás para frente: buraco menor primeiro
    for i in range(n):
        R = blob_raio(rng, raios[i], 0.035 + 0.02 * i / n, th)
        t.camada(r - R, cores[i % len(cores)], profundo=0.0)


def ilha(t, rng, cores, cx=0.5, cy=0.5, n=None, rmax=0.85, rmin=0.08, esc=(1.0, 1.0)):
    """Curvas de nível: camadas cada vez menores por cima (topografia)."""
    n = n or len(cores)
    dx, dy = (xx - cx) / esc[0], (yy - cy) / esc[1]
    r = np.sqrt(dx * dx + dy * dy)
    th = np.arctan2(dy, dx)
    raios = np.linspace(rmax, rmin, n)
    for i in range(n):
        R = blob_raio(rng, raios[i], 0.04 * (raios[i] / rmax) + 0.01, th)
        t.camada(R - r, cores[i % len(cores)])


def circulo(t, cx, cy, r, cor, esc=(1.0, 1.0)):
    d = r - np.sqrt(((xx - cx) / esc[0]) ** 2 + ((yy - cy) / esc[1]) ** 2)
    t.camada(d, cor, sombra=0.8)


def folha(t, cx, cy, comp, larg, ang, cor):
    a = math.radians(ang)
    u = (xx - cx) * math.cos(a) + (yy - cy) * math.sin(a)
    v = -(xx - cx) * math.sin(a) + (yy - cy) * math.cos(a)
    # formato de gota: mais larga perto da base
    tt = np.clip(u / comp, -1, 1)
    w = larg * np.sqrt(np.clip(1 - tt * tt, 0, 1)) * (1 - 0.35 * tt)
    d = np.minimum(w - np.abs(v), comp - np.abs(u))
    t.camada(d, cor, sombra=0.7, curva=0.5)


def paisagem(t, rng, cores, sol="#f0dfa6", folhas=None, n=8):
    """Colinas em camadas com sol e folhas (ref 4)."""
    sx, sy = rng.uniform(0.22, 0.78), rng.uniform(0.14, 0.26)
    circulo(t, sx, sy, rng.uniform(0.06, 0.09), sol)
    folhas = folhas or cores[:4]
    for k in range(rng.integers(3, 6)):
        fx = rng.uniform(0.06, 0.94)
        if abs(fx - sx) < 0.15:
            fx = (fx + 0.35) % 0.9 + 0.05
        folha(t, fx, rng.uniform(0.12, 0.38), rng.uniform(0.035, 0.06),
              rng.uniform(0.018, 0.028), rng.uniform(-110, -70),
              folhas[rng.integers(len(folhas))])
    ordem = list(reversed(cores))[:n]
    pos = np.linspace(0.42, 0.95, len(ordem))
    for i, c in enumerate(ordem):
        o = Onda(rng, 0.055, n=3, fmin=0.6, fmax=2.2)
        t.camada(yy - (pos[i] + o(xx)), c)


# ---------------------------------------------------------------- 30 artes
def arte(idx, fn):
    rng = np.random.default_rng(1000 + idx)
    fn(rng)


def P(nome, inv=False):
    c = PALETAS[nome]
    return list(reversed(c)) if inv else list(c)


ARTES = []


def reg(nome):
    def deco(f):
        ARTES.append((nome, f))
        return f
    return deco


# --- Coleção 1: Oceano (teal + ocre) — ref. 1
@reg("01_oceano_ondas")
def _(rng):
    t = Tela(FUNDOS["oceano"]); ondas(t, rng, P("oceano", True), ang=-8, amp=0.07); t.textura(rng); t.vinheta(); return t

@reg("02_oceano_diagonal")
def _(rng):
    t = Tela(FUNDOS["oceano"]); ondas(t, rng, P("oceano"), ang=35, de_cima=False, amp=0.08, inicio=0.0, fim=1.0); t.textura(rng); t.vinheta(); return t

@reg("03_oceano_fitas")
def _(rng):
    t = Tela("#1d3a46"); fitas(t, rng, P("oceano")[2:], ang=-20, n=11); t.textura(rng); t.vinheta(); return t

@reg("04_oceano_moldura")
def _(rng):
    t = Tela("#efe2bf"); moldura(t, rng, P("oceano")[::-1][2:] , rmin=0.12, rmax=0.80); t.textura(rng); t.vinheta(); return t

@reg("05_oceano_topografia")
def _(rng):
    t = Tela("#173440"); ilha(t, rng, P("oceano")[1:], cx=0.62, cy=0.58, rmax=0.95); t.textura(rng); t.vinheta(); return t

# --- Coleção 2: Terracota — ref. 2
@reg("06_terracota_fitas")
def _(rng):
    t = Tela(FUNDOS["terracota"]); fitas(t, rng, P("terracota")[:8], ang=-6, n=12, larg=(0.04, 0.09)); t.textura(rng); t.vinheta(0.06); return t

@reg("07_terracota_ondas")
def _(rng):
    t = Tela(FUNDOS["terracota"]); ondas(t, rng, P("terracota", True), ang=0, amp=0.06, inicio=0.08); t.textura(rng); t.vinheta(); return t

@reg("08_terracota_diagonal")
def _(rng):
    t = Tela(FUNDOS["terracota"]); fitas(t, rng, P("terracota")[:8], ang=40, n=14, larg=(0.04, 0.10)); t.textura(rng); t.vinheta(); return t

@reg("09_terracota_moldura")
def _(rng):
    t = Tela("#f8eee2"); moldura(t, rng, P("terracota", True), rmin=0.10, rmax=0.82, esc=(1.0, 1.0)); t.textura(rng); t.vinheta(); return t

@reg("10_terracota_topografia")
def _(rng):
    t = Tela("#f3dfc8"); ilha(t, rng, P("terracota", True)[1:], cx=0.4, cy=0.45, rmax=0.9); t.textura(rng); t.vinheta(); return t

# --- Coleção 3: Oliva e areia — ref. 3
@reg("11_oliva_dunas")
def _(rng):
    t = Tela(FUNDOS["oliva"]); ondas(t, rng, P("oliva", True)[1:], ang=-12, amp=0.05, inicio=0.22, fim=0.95); t.textura(rng); t.vinheta(); return t

@reg("12_oliva_vale")
def _(rng):
    t = Tela(FUNDOS["oliva"]); ondas(t, rng, P("oliva", True), ang=10, amp=0.07, inicio=0.15, fim=0.95); t.textura(rng); t.vinheta(); return t

@reg("13_oliva_queda")
def _(rng):
    t = Tela("#55582c"); ondas(t, rng, P("oliva"), ang=-25, de_cima=False, amp=0.06, inicio=0.05, fim=0.9); t.textura(rng); t.vinheta(); return t

@reg("14_oliva_fitas")
def _(rng):
    t = Tela(FUNDOS["oliva"]); fitas(t, rng, P("oliva")[:8], ang=-30, n=12); t.textura(rng); t.vinheta(); return t

@reg("15_oliva_topografia")
def _(rng):
    t = Tela("#55582c"); ilha(t, rng, P("oliva")[1:], cx=0.55, cy=0.6, rmax=0.95, esc=(1.3, 0.9)); t.textura(rng); t.vinheta(); return t

# --- Coleção 4: Sálvia (paisagem) — ref. 4
@reg("16_salvia_paisagem")
def _(rng):
    t = Tela(FUNDOS["salvia"]); paisagem(t, rng, P("salvia")); t.textura(rng); t.vinheta(0.06); return t

@reg("17_salvia_colinas")
def _(rng):
    t = Tela(FUNDOS["salvia"]); paisagem(t, rng, P("salvia"), sol="#f4e3b0"); t.textura(rng); t.vinheta(0.06); return t

@reg("18_salvia_ondas")
def _(rng):
    t = Tela(FUNDOS["salvia"]); ondas(t, rng, P("salvia", True), ang=5, amp=0.065, inicio=0.1); t.textura(rng); t.vinheta(); return t

@reg("19_salvia_lago")
def _(rng):
    t = Tela("#f6f3ea"); moldura(t, rng, P("salvia")[::-1], rmin=0.12, rmax=0.8, esc=(1.35, 0.8)); t.textura(rng); t.vinheta(); return t

@reg("20_salvia_folhas")
def _(rng):
    t = Tela(FUNDOS["salvia"])
    ondas(t, rng, P("salvia", True)[:5], ang=0, amp=0.05, inicio=0.55, fim=0.95)
    for k in range(9):
        folha(t, rng.uniform(0.1, 0.9), rng.uniform(0.1, 0.5), rng.uniform(0.04, 0.08),
              rng.uniform(0.02, 0.035), rng.uniform(-130, -50), P("salvia")[rng.integers(5)])
    t.textura(rng); t.vinheta(0.06); return t

# --- Coleção 5: Pêssego — ref. 5
@reg("21_pessego_portal")
def _(rng):
    t = Tela("#fdf3e4"); moldura(t, rng, P("pessego", True), rmin=0.14, rmax=0.82, esc=(1.35, 0.85)); t.textura(rng); t.vinheta(); return t

@reg("22_pessego_portal_redondo")
def _(rng):
    t = Tela("#fdf3e4"); moldura(t, rng, P("pessego", True) + P("pessego", True)[2:], rmin=0.10, rmax=0.85, esc=(1, 1)); t.textura(rng); t.vinheta(); return t

@reg("23_pessego_ondas")
def _(rng):
    t = Tela(FUNDOS["pessego"]); ondas(t, rng, P("pessego", True), ang=-15, amp=0.07, inicio=0.12); t.textura(rng); t.vinheta(); return t

@reg("24_pessego_topografia")
def _(rng):
    t = Tela("#e59f66"); ilha(t, rng, P("pessego")[1:] , cx=0.5, cy=0.52, rmax=0.85, esc=(1.2, 0.9)); t.textura(rng); t.vinheta(); return t

@reg("25_pessego_fitas")
def _(rng):
    t = Tela(FUNDOS["pessego"]); fitas(t, rng, P("pessego")[:6], ang=25, n=12); t.textura(rng); t.vinheta(); return t

# --- Coleção 6: Marfim / seda — ref. 6
@reg("26_marfim_seda")
def _(rng):
    t = Tela("#efe8d9"); fitas(t, rng, P("marfim")[2:], ang=-35, n=16, larg=(0.06, 0.13), seda=True); t.textura(rng, 0.7); t.vinheta(); return t

@reg("27_marfim_seda_vertical")
def _(rng):
    t = Tela("#efe8d9"); fitas(t, rng, P("marfim")[2:], ang=75, n=16, larg=(0.06, 0.13), seda=True); t.textura(rng, 0.7); t.vinheta(); return t

@reg("28_marfim_ondas")
def _(rng):
    t = Tela(FUNDOS["marfim"]); ondas(t, rng, P("marfim", True), ang=-10, amp=0.06, inicio=0.1); t.textura(rng, 0.8); t.vinheta(); return t

@reg("29_marfim_moldura")
def _(rng):
    t = Tela("#faf7ef"); moldura(t, rng, P("marfim", True), rmin=0.14, rmax=0.82, esc=(1.3, 0.85)); t.textura(rng, 0.8); t.vinheta(); return t

@reg("30_marfim_topografia")
def _(rng):
    t = Tela("#a49272"); ilha(t, rng, P("marfim")[1:], cx=0.45, cy=0.55, rmax=0.95); t.textura(rng, 0.8); t.vinheta(); return t


if __name__ == "__main__":
    so = [a for a in sys.argv[1:] if not a.startswith("--")]
    for i, (nome, f) in enumerate(ARTES):
        if so and not any(nome.startswith(s) for s in so):
            continue
        rng = np.random.default_rng(1000 + i)
        f(rng).salvar(nome)
