"""
Gerador de 30 artes em estilo "papel recortado em camadas" (paper-cut)
para adesivos de cubos 40x40 cm.

6 paletas x 5 artes, sem formas circulares: rasgos, cacos, origami, plissado,
chevron, arlequim, blocos, folhagem, pinceladas, capim, cortina, tranças etc.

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


def tx_fibras(rng, vertical=False, forca=0.03):
    """Fibras alongadas (papel de linho)."""
    n = ruido(rng, 300, (1, 0.04)) * 0.7 + ruido(rng, 600, (1, 0.02)) * 0.3
    if vertical:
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

    def camada(self, d, cor, tex=None, sombra=1.0, curva=1.0, contorno_mm=6.0,
               base=None, rasgo=None):
        """
        d: distância assinada (unid. normalizadas), positivo = dentro.
        Pinta uma folha de papel com sombra projetada, borda iluminada e textura.
        base: d da peça inteira quando 'd' é só um trecho dela (tranças):
              o relevo vem da peça inteira e o corte não faz sombra sobre ela.
        rasgo: largura (px, array S x S) da borda branca de papel rasgado.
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
            if base is not None:
                escuro = escuro * (1 - np.clip(base[sl] * S + 0.5, 0, 1))
            img *= (1 - np.clip(escuro, 0, 0.65) * (1 - m))[..., None]
        if base is not None:
            px = base[sl] * S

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
        if rasgo is not None:
            rw = rasgo[sl]
            k = np.clip(1 - dentro / np.maximum(rw, 1), 0, 1) ** 0.6
            branco = np.array([0.985, 0.975, 0.955], np.float32) * (1 + 0.04 * e * lam)[..., None]
            cor_px = cor_px * (1 - k[..., None]) + branco * k[..., None]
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
# Conjunto sem formas circulares: retas, rasgos, folhas, pinceladas, dobras.

def ruido1d(rng, t, nos=300, amp=1.0):
    """Ruído 1D (borda de papel rasgado) avaliado em t (0..1)."""
    k = np.linspace(-0.3, 1.3, nos)
    v = rng.standard_normal(nos).astype(np.float32)
    return amp * np.interp(t, k, v).astype(np.float32)


def rasgado(t, rng, cores, ang=0.0, n=None, inicio=0.1, fim=0.95, amp=0.05, tex=None):
    """Tiras de papel rasgado à mão, com a borda branca da fibra exposta."""
    u, v = rot(ang)
    n = n or len(cores)
    pos = np.linspace(inicio, fim, n)
    base = Onda(rng, amp, fmin=0.4, fmax=1.6)
    for i in range(n):
        c = (pos[i] + base(u, 0.4 * i) * rng.uniform(0.6, 1.2) + Onda(rng, amp * 0.4, n=3)(u)
             + ruido1d(rng, u, 160, 0.006) + ruido1d(rng, u, 900, 0.0022) + ruido1d(rng, u, 3000, 0.0008))
        rw = (0.004 + 0.0035 * (0.5 + 0.5 * np.tanh(ruido1d(rng, u, 120)))) * S
        t.camada(v - c, cores[i % len(cores)], tex=tex_de(tex, i), rasgo=rw, curva=0.25)


def triangulo(a, b, c):
    """Distância assinada (positivo dentro) de um triângulo."""
    pts = [a, b, c]
    area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    sgn = 1 if area > 0 else -1
    d = None
    for i in range(3):
        p, q = pts[i], pts[(i + 1) % 3]
        ex, ey = q[0] - p[0], q[1] - p[1]
        L = math.hypot(ex, ey)
        di = sgn * (ex * (yy - p[1]) - ey * (xx - p[0])) / L
        d = di if d is None else np.minimum(d, di)
    return d


def estilhacos(t, rng, cores, n=12, tex=None, tam=(0.35, 0.9)):
    """Triângulos grandes sobrepostos, como cacos de papel."""
    for i in range(n):
        cx, cy = rng.uniform(-0.1, 1.1, 2)
        s = rng.uniform(*tam)
        a0 = rng.uniform(0, 2 * math.pi)
        angs = a0 + np.sort(rng.uniform(0, 2 * math.pi, 3))
        angs = [a0, a0 + rng.uniform(1.6, 2.4), a0 + rng.uniform(3.8, 4.6)]
        pts = [(cx + s * math.cos(a) * rng.uniform(0.5, 1), cy + s * math.sin(a) * rng.uniform(0.5, 1)) for a in angs]
        t.camada(triangulo(*pts), cores[i % len(cores)], tex=tex_de(tex, i), curva=0.6)


def facetas(t, rng, cores, n=None, tex=None, ang=0.0, inicio=0.05, fim=0.97, nos=(4, 8)):
    """Origami / low-poly: camadas com bordas retas e quinas vivas."""
    u, v = rot(ang)
    n = n or len(cores)
    pos = np.linspace(inicio, fim, n)
    for i in range(n):
        k = rng.integers(*nos)
        xs = np.concatenate([[-0.5], np.sort(rng.uniform(-0.1, 1.1, k)), [1.5]])
        ys = rng.uniform(-0.09, 0.09, k + 2)
        c = pos[i] + np.interp(u, xs, ys).astype(np.float32)
        t.camada(v - c, cores[i % len(cores)], tex=tex_de(tex, i), curva=0.4)


def cortina(t, rng, cores, fileiras=3, tex=None):
    """Faixas penduradas de cima, terminando em ponta, em fileiras."""
    k = 0
    for f in range(fileiras):
        nb = rng.integers(5, 8)
        xs = np.sort(rng.uniform(-0.05, 1.05, nb))
        for b in range(nb):
            w = rng.uniform(0.08, 0.17)
            L = rng.uniform(0.95, 1.1) - f * rng.uniform(0.22, 0.30)
            sway = Onda(rng, 0.02, n=2, fmin=0.5, fmax=1.5)
            dx = xx - xs[b] - sway(yy) * yy
            ponta = L - yy - 0.9 * np.abs(dx)
            d = np.minimum(w / 2 - np.abs(dx), ponta)
            t.camada(d, cores[k % len(cores)], tex=tex_de(tex, k))
            k += 1


def terracos(t, rng, cores, ang=0.0, n=None, inicio=0.08, fim=0.95, tex=None, degraus=6):
    """Degraus em curva (terraços de plantio / escadaria)."""
    u, v = rot(ang)
    n = n or len(cores)
    pos = np.linspace(inicio, fim, n)
    xs = np.sort(rng.uniform(-0.05, 1.05, degraus))
    hs = rng.uniform(0.03, 0.07, degraus) * rng.choice([-1, 1], degraus)
    for i in range(n):
        c = pos[i] - hs.sum() / 2
        for x0, h in zip(xs + rng.uniform(-0.04, 0.04, degraus), hs):
            c = c + h * (0.5 + 0.5 * np.tanh((u - x0) / 0.012))
        c = c + Onda(rng, 0.012, n=2)(u)
        t.camada(v - c, cores[i % len(cores)], tex=tex_de(tex, i), curva=0.7)


def chevron(t, rng, cores, ang=0.0, n=14, amp=0.10, dentes=2.5, tex=None, inicio=-0.05, fim=1.05):
    """Espinha de peixe: Vs paralelos bem marcados."""
    u, v = rot(ang)
    ph = rng.uniform(0, 1)
    tri = np.sqrt((((u * dentes + ph) % 1) - 0.5) ** 2 + 0.0004) * 2
    pos = np.linspace(inicio, fim, n)
    for i in range(n):
        c = pos[i] + amp * (tri - 0.5)
        t.camada(v - c, cores[i % len(cores)], tex=tex_de(tex, i), curva=0.6)


def folha_grande(t, rng, cx, cy, comp, larg, ang, cor, tex=None):
    """Folha alongada com nervura central e laterais em relevo."""
    a = math.radians(ang)
    u = (xx - cx) * math.cos(a) + (yy - cy) * math.sin(a)
    v = -(xx - cx) * math.sin(a) + (yy - cy) * math.cos(a)
    curva_ = rng.uniform(-0.25, 0.25) * (u / comp) ** 2 * comp
    v = v - curva_
    tt = np.clip(u / comp, -1, 1)
    w = larg * np.sqrt(np.clip(1 - tt * tt, 0, 1)) * (1 + 0.25 * tt) * np.clip(1 - tt, 0, 1) ** 0.3
    d = np.minimum(w - np.abs(v), comp - np.abs(u))
    nerv = np.exp(-(v / (0.0018)) ** 2) * (np.abs(tt) < 0.95)
    lat = (((u + np.abs(v) * 1.3) / (comp * 0.16)) % 1)
    lat = np.exp(-((lat - 0.5) / 0.04) ** 2) * (np.abs(v) < w * 0.85)
    veio = 1 - 0.13 * nerv - 0.06 * lat
    if tex is not None:
        veio = veio * tex
    t.camada(d, cor, tex=veio.astype(np.float32), curva=0.6)


def folhagem(t, rng, cores, qtd=16, tex=None, tam=(0.20, 0.36)):
    """Folhas grandes sobrepostas cobrindo o quadro."""
    for k in range(qtd):
        comp = rng.uniform(*tam)
        folha_grande(t, rng, rng.uniform(-0.05, 1.05), rng.uniform(-0.05, 1.05), comp,
                     comp * rng.uniform(0.28, 0.42), rng.uniform(0, 360), cores[k % len(cores)], tex=tex)


def pinceladas(t, rng, cores, qtd=10, ang=-20, tex=None, larg=(0.07, 0.16), dispersao=40):
    """Pinceladas largas em papel, com pontas afinando e estrias."""
    for k in range(qtd):
        a = ang + rng.uniform(-dispersao, dispersao)
        u, v = rot(a, *rng.uniform(0.0, 1.0, 2))
        u0, u1 = rng.uniform(-0.3, 0.2), rng.uniform(0.7, 1.3)
        c = 0.5 + Onda(rng, 0.06, n=2, fmin=0.3, fmax=1.0)(u)
        tt = (u - u0) / (u1 - u0)
        tc = np.clip(tt, 0, 1)
        fora = np.abs(tt - tc) * (u1 - u0)
        w0 = rng.uniform(*larg)
        w = w0 / 2 * np.sin(math.pi * tc) ** 0.45 * (1 + 0.15 * np.sin(2 * math.pi * tc * rng.uniform(1, 3)))
        d = w - np.abs(v - c) - fora
        estria = 1 + 0.05 * np.sin(2 * math.pi * (v - c) / (2.2 * MM) + ruido1d(rng, u, 50, 1.5)) \
            * (0.5 + 0.5 * np.sin(2 * math.pi * (v - c) / (9 * MM)))
        if tex is not None:
            estria = estria * tex
        t.camada(d, cores[k % len(cores)], tex=estria.astype(np.float32))


def plissado(t, rng, cores, ang=0.0, n=20, amp=0.08, tex=None, inicio=-0.03, fim=1.03):
    """Papel sanfonado: dobras paralelas com luz e sombra em cada vinco."""
    u, v = rot(ang)
    base = Onda(rng, amp, fmin=0.3, fmax=1.2)
    pos = np.linspace(inicio, fim, n)
    passo = (fim - inicio) / n
    for i in range(n):
        c = pos[i] + base(u, 0.08 * i) + Onda(rng, amp * 0.15, n=2)(u)
        dentro = np.clip((v - c) / (passo * 1.4), 0, 1)
        grad = (1.06 - 0.26 * dentro ** 0.8).astype(np.float32)
        if tex is not None:
            grad = grad * tex
        t.camada(v - c, cores[i % len(cores)], tex=grad, curva=0.4, sombra=0.8)


def losangos(t, rng, cores, linhas=10, por_linha=4, tex=None, onda=0.0):
    """Arlequim: losangos sobrepostos, fileira por fileira."""
    sp = 1 / por_linha
    ys = np.linspace(-0.08, 1.08, linhas)
    alto = (ys[1] - ys[0]) * 1.25
    o = Onda(rng, onda, n=2, fmin=0.5, fmax=1.2) if onda else (lambda z: 0)
    k = 0
    for j, y0 in enumerate(ys):
        off = (j % 2) * sp / 2
        xw = xx + o(yy)
        q = (xw - off) / sp
        idx = np.floor(q)
        dx = (q - idx - 0.5) * sp
        d = sp * 0.5 - (np.abs(dx) + np.abs(yy - y0) * (sp * 0.5) / alto)
        for par in (0, 1):
            dm = np.where((idx % 2) == par, d, -1.0)
            t.camada(dm, cores[k % len(cores)], tex=tex_de(tex, k), curva=0.5)
            k += 1


def caixa(cx, cy, w, h, r, ang):
    u, v = rot(ang, cx, cy)
    qx = np.abs(u - 0.5) - (w / 2 - r)
    qy = np.abs(v - 0.5) - (h / 2 - r)
    fora = np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2) + np.minimum(np.maximum(qx, qy), 0)
    return r - fora


def blocos(t, rng, cores, qtd=14, tex=None, giro=12):
    """Colagem de retângulos e barras de cantos arredondados."""
    itens = []
    for _ in range(qtd):
        if rng.uniform() < 0.35:  # barra comprida
            w, h = rng.uniform(0.6, 1.2), rng.uniform(0.06, 0.12)
        else:
            w, h = rng.uniform(0.18, 0.55), rng.uniform(0.18, 0.55)
        if rng.uniform() < 0.5:
            w, h = h, w
        itens.append((rng.uniform(0, 1), rng.uniform(0, 1), w, h))
    itens.sort(key=lambda b: -b[2] * b[3])
    for k, (cx, cy, w, h) in enumerate(itens):
        r = min(w, h) * rng.uniform(0.08, 0.3)
        d = caixa(cx, cy, w, h, r, rng.uniform(-giro, giro))
        t.camada(d, cores[k % len(cores)], tex=tex_de(tex, k), curva=0.6)


def laminas(t, rng, cores, qtd=26, tex=None, altura=(0.25, 0.85), larg=(0.04, 0.08), vento=0.0):
    """Lâminas de capim/folhas longas brotando da base, curvadas."""
    alts = np.sort(rng.uniform(*altura, qtd))[::-1]  # mais altas atrás
    for k in range(qtd):
        x0 = rng.uniform(-0.05, 1.05)
        h = alts[k]
        ytip = 1.02 - h
        dobra = (rng.uniform(-0.25, 0.25) + vento) * h
        s = np.clip((1.02 - yy) / h, 0, 1)  # 0 na base, 1 na ponta
        xc = x0 + dobra * s ** 2
        w = rng.uniform(*larg) / 2 * (1 - s) ** 0.75
        fora = np.clip(ytip - yy, 0, None)
        d = w - np.abs(xx - xc) - fora
        nerv = (1 - 0.10 * np.exp(-((xx - xc) / 0.0015) ** 2)).astype(np.float32)
        if tex is not None:
            nerv = nerv * tex
        t.camada(d, cores[k % len(cores)], tex=nerv, curva=0.5, sombra=0.9)


def cachoeira(t, rng, cores, n=None, tex=None, amp=0.12):
    """Faixas verticais caindo, como água em cascata."""
    n = n or len(cores)
    ondas(t, rng, cores, ang=90 + rng.uniform(-12, 12), amp=amp, n=n, var=0.45, fmin=0.6, fmax=1.6,
          inicio=0.0, fim=1.0, tex=tex)


def ondas(t, rng, cores, ang=0.0, de_cima=True, amp=0.06, n=None, var=0.35,
          inicio=0.12, fim=0.92, tex=None, fmin=0.3, fmax=1.5):
    u, v = rot(ang)
    n = n or len(cores)
    base = Onda(rng, amp, fmin=fmin, fmax=fmax)
    pos = np.linspace(inicio, fim, n) + rng.uniform(-0.02, 0.02, n)
    if not de_cima:
        pos = pos[::-1]
    for i in range(n):
        c = pos[i] + base(u, 0.25 * i) * rng.uniform(0.75, 1.15) + Onda(rng, amp * var, n=3, fmin=0.4, fmax=1.8)(u)
        d = (v - c) if de_cima else (c - v)
        t.camada(d, cores[i % len(cores)], tex=tex_de(tex, i))


def op_art(t, rng, cores, ang=0.0, n=24, amp=0.14, tex=None):
    """Listras finas e muito onduladas, alto contraste."""
    ondas(t, rng, cores, ang=ang, amp=amp, n=n, var=0.15, fmin=0.6, fmax=1.4,
          inicio=-0.1, fim=1.1, tex=tex)


def tranca(t, rng, cores, ang=0.0, faixas=3, tex=None, cruzes=3.0, larg=0.075):
    """Fitas trançadas: passam por cima e por baixo alternadamente."""
    u, v = rot(ang)
    centros = np.linspace(0.5 / faixas, 1 - 0.5 / faixas, faixas)
    A = 0.5 / faixas * 0.75
    k = 0
    for c0 in centros:
        ph = rng.uniform(0, 2 * math.pi)
        s = np.sin(2 * math.pi * cruzes * u + ph)
        wob = Onda(rng, 0.01, n=2)(u)
        dA = larg / 2 - np.abs(v - (c0 + A * s + wob))
        dB = larg / 2 - np.abs(v - (c0 - A * s + wob))
        cA, cB = cores[k % len(cores)], cores[(k + 1) % len(cores)]
        # cruzamento j: fase = (2*pi*cruzes*u + ph)/pi
        j = np.floor((2 * math.pi * cruzes * u + ph) / math.pi + 0.5)
        t.camada(dA, cA, tex=tex_de(tex, k))
        t.camada(dB, cB, tex=tex_de(tex, k + 1))
        t.camada(np.where(j % 2 == 0, dA, -1.0), cA, tex=tex_de(tex, k), base=dA)
        k += 2


# ---------------------------------------------------------------- 30 artes
ARTES = []


def reg(nome):
    def deco(f):
        ARTES.append((nome, f))
        return f
    return deco


# ===== OCEANO
@reg("01_oceano_papel_rasgado")
def _(rng):
    t = Tela("#e9e4d6")
    rasgado(t, rng, P("oceano", "claro"), ang=-6, inicio=0.06, fim=0.95, tex=tx_fibras(rng, forca=0.025))
    return t

@reg("02_oceano_estilhacos")
def _(rng):
    t = Tela("#173440")
    estilhacos(t, rng, P("oceano", "alterna"), n=13, tex=tx_canelado(60, 4))
    return t

@reg("03_oceano_plissado")
def _(rng):
    t = Tela("#21414d")
    plissado(t, rng, P("oceano", "alterna")[:4] * 6, ang=-25, n=22, amp=0.10)
    return t

@reg("04_oceano_algas")
def _(rng):
    t = Tela("#e9d7a8")
    laminas(t, rng, P("oceano", "escuro")[:7], qtd=30, altura=(0.35, 0.95), larg=(0.05, 0.10), vento=0.15)
    return t

@reg("05_oceano_tranca")
def _(rng):
    t = Tela("#e9e4d6")
    tranca(t, rng, ["#21414d", "#e8c27e", "#466c76", "#d99a55", "#9cb9b4", "#2e5562"], ang=-15, faixas=4,
           tex=tx_tecido(2.5), larg=0.09)
    return t

# ===== TERRACOTA
@reg("06_terracota_chevron")
def _(rng):
    t = Tela("#f8eee2")
    chevron(t, rng, P("terracota", "alterna"), ang=0, n=13, amp=0.16, dentes=2, tex=tx_canelado(0, 3))
    return t

@reg("07_terracota_blocos")
def _(rng):
    t = Tela("#f3dfc8")
    blocos(t, rng, P("terracota", "alterna"), qtd=15, tex=tx_feltro(rng))
    return t

@reg("08_terracota_pinceladas")
def _(rng):
    t = Tela("#f8eee2")
    pinceladas(t, rng, P("terracota", "escuro")[:8], qtd=12, ang=-25, dispersao=25)
    return t

@reg("09_terracota_cascata")
def _(rng):
    t = Tela("#f8eee2")
    cachoeira(t, rng, P("terracota", "alterna"), tex=CONTORNO, amp=0.13)
    return t

@reg("10_terracota_arlequim")
def _(rng):
    t = Tela("#4a2e25")
    losangos(t, rng, P("terracota", "alterna"), linhas=10, por_linha=4, tex=tx_pontos(4.5))
    return t

# ===== OLIVA
@reg("11_oliva_folhagem")
def _(rng):
    t = Tela("#55582c")
    folhagem(t, rng, P("oliva", "alterna"), qtd=18)
    return t

@reg("12_oliva_terracos")
def _(rng):
    t = Tela("#f6ecd6")
    terracos(t, rng, P("oliva", "claro"), ang=-10, degraus=7, tex=tx_fibras(rng))
    return t

@reg("13_oliva_op_art")
def _(rng):
    t = Tela("#f6ecd6")
    op_art(t, rng, ["#55582c", "#eedfbf", "#808346", "#f6ecd6", "#9a9a5e", "#e3cfa6"], ang=20, n=22)
    return t

@reg("14_oliva_cortina")
def _(rng):
    t = Tela("#f6ecd6")
    cortina(t, rng, P("oliva", "alterna"), fileiras=3, tex=tx_canelado(90, 3.5))
    return t

@reg("15_oliva_origami")
def _(rng):
    t = Tela("#eedfbf")
    facetas(t, rng, P("oliva", "alterna"), ang=-15, tex=tx_feltro(rng))
    return t

# ===== SÁLVIA
@reg("16_salvia_folhagem")
def _(rng):
    t = Tela("#f1efe3")
    folhagem(t, rng, P("salvia", "escuro")[:6], qtd=14, tam=(0.25, 0.45), tex=tx_fibras(rng, forca=0.03))
    return t

@reg("17_salvia_arlequim")
def _(rng):
    t = Tela("#f1efe3")
    losangos(t, rng, P("salvia", "alterna"), linhas=13, por_linha=5, tex=CONTORNO, onda=0.04)
    return t

@reg("18_salvia_cortina")
def _(rng):
    t = Tela("#f6f3ea")
    cortina(t, rng, P("salvia", "escuro")[:7], fileiras=4, tex=tx_fibras(rng, vertical=True))
    return t

@reg("19_salvia_plissado")
def _(rng):
    t = Tela("#f1efe3")
    plissado(t, rng, ["#e4ecdc", "#b2ccb5", "#cfdfcb", "#8fb39c"] * 6, ang=70, n=20, amp=0.12)
    return t

@reg("20_salvia_estilhacos")
def _(rng):
    t = Tela("#f6f3ea")
    estilhacos(t, rng, P("salvia", "alterna"), n=12, tex=tx_pontos(5), tam=(0.3, 0.75))
    return t

# ===== PÊSSEGO
@reg("21_pessego_papel_rasgado")
def _(rng):
    t = Tela("#fdf2e3")
    rasgado(t, rng, P("pessego", "escuro"), ang=35, inicio=-0.05, fim=1.0, amp=0.08, tex=tx_feltro(rng))
    return t

@reg("22_pessego_chevron")
def _(rng):
    t = Tela("#fdf2e3")
    chevron(t, rng, P("pessego", "alterna"), ang=90, n=14, amp=0.10, dentes=3.5, tex=tx_tecido(3))
    return t

@reg("23_pessego_tranca")
def _(rng):
    t = Tela("#fdf2e3")
    tranca(t, rng, ["#c9763c", "#fbe7cf", "#e59f66", "#f4c899", "#d98a4e", "#f8d9b4"], ang=80, faixas=3,
           tex=CONTORNO, larg=0.12, cruzes=2.2)
    return t

@reg("24_pessego_terracos")
def _(rng):
    t = Tela("#c9763c")
    terracos(t, rng, P("pessego", "escuro")[1:], ang=25, degraus=5, inicio=0.0, fim=1.0, tex=tx_canelado(25, 4))
    return t

@reg("25_pessego_pinceladas")
def _(rng):
    t = Tela("#fdf2e3")
    pinceladas(t, rng, P("pessego", "alterna"), qtd=14, ang=60, dispersao=60, larg=(0.06, 0.14))
    return t

# ===== MARFIM
@reg("26_marfim_op_art")
def _(rng):
    t = Tela("#faf7ef")
    op_art(t, rng, ["#7f6c50", "#faf7ef", "#c4b494", "#f3eee2", "#a49272", "#e9e1cd"], ang=-30, n=26, amp=0.11)
    return t

@reg("27_marfim_origami")
def _(rng):
    t = Tela("#6e5d44")
    facetas(t, rng, P("marfim", "alterna"), ang=60, tex=tx_canelado(-30, 3), nos=(3, 6))
    return t

@reg("28_marfim_blocos")
def _(rng):
    t = Tela("#faf7ef")
    blocos(t, rng, P("marfim", "alterna"), qtd=16, tex=CONTORNO, giro=25)
    return t

@reg("29_marfim_capim")
def _(rng):
    t = Tela("#f3eee2")
    laminas(t, rng, P("marfim", "escuro")[:6], qtd=34, altura=(0.3, 0.9), larg=(0.035, 0.07), vento=-0.2)
    return t

@reg("30_marfim_cascata")
def _(rng):
    t = Tela("#faf7ef")
    cachoeira(t, rng, P("marfim", "escuro"), tex=tx_tecido(2.5), amp=0.10)
    return t


if __name__ == "__main__":
    so = [a for a in sys.argv[1:] if not a.startswith("--")]
    for i, (nome, f) in enumerate(ARTES):
        if so and not any(nome.startswith(s) for s in so):
            continue
        rng = np.random.default_rng(3000 + i)
        t = f(rng)
        t.textura(rng, 0.8)
        t.vinheta()
        t.salvar(nome)
