#!/usr/bin/env python3
"""Build Plan A (v3 — Lean 8-Slide Split-Code Edition): THE EMPIRE (V40) Defense Deck.

Course: 南京大学《智能程序设计-C》期末课程设计答辩
Team:   南京大学新生学院
        成员 A  · 成员 B  · 成员 C  · 成员 D 
Output: defense_ppt/THE_EMPIRE_答辩PPT_方案A_深空工业风.pptx (8 slides, 16:9, ~3-min script)
"""
import re
import sys
from pathlib import Path

SKILL_SCRIPTS = r"C:\Users\35596\.gemini\config\skills\slide-maker\scripts"
if SKILL_SCRIPTS not in sys.path:
    sys.path.insert(0, SKILL_SCRIPTS)

from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.oxml import parse_xml
from pptx.oxml.ns import qn
from pptx.util import Inches, Pt

import deckkit as dk

# ── PATHS ─────────────────────────────────────────────────────────────────────
REPO = Path(r"c:\Users\35596\Desktop\THE_EMPIRE_Main")
PPT_DIR = REPO / "defense_ppt"
ASSETS = PPT_DIR / "assets"
OUT_PPTX = PPT_DIR / "THE_EMPIRE_答辩PPT_方案A_深空工业风.pptx"

# ── PALETTE (THE EMPIRE V40: Deep Cold Steel + Tactical Amber + Laser Cyan) ──
VOID = "0A131E"          # Deep space canvas
PANEL = "122234"         # Elevated dark steel card
PANEL2 = "0E1B2A"        # Subtle dark strip
CODE_BG = "0B1522"       # Code editor ground
CODE_TOP = "132336"      # Code editor title bar
HL_CYAN = "12293D"       # Highlighted code row (cyan slides)
HL_AMBER = "241E15"      # Highlighted code row (amber slides)
LINE_DARK = "36506B"     # Structural hairline on VOID
AMBER = "F2AA38"         # Tactical amber gold on dark
CYAN = "4BE1F0"          # Laser ice-cyan on dark
ICE = "E2ECF6"           # High-contrast primary body ink on dark
MUTE_D = "9AB3C9"        # Secondary/caption ink on dark

# Syntax highlighting tokens (all >= 5.0:1 contrast on CODE_BG / HL_CYAN / HL_AMBER)
SYN_LNUM = "7B99B8"      # Line numbers
SYN_KW = "4BE1F0"        # C keywords (if, else, for, return, float, int...)
SYN_TYPE = "F2AA38"      # Custom structs / enums (GameState, Vec2, Resource...)
SYN_FN = "8BE8FF"        # Function names
SYN_NUM = "F7CE78"       # Numeric literals
SYN_CMT = "8CA9C6"       # Comments (italic)
SYN_PLAIN = "E2ECF6"     # Identifiers & operators

BG_LIGHT = "F4F7FA"      # Crisp engineering blueprint ground (Slide 3 breath)
NAVY = "0F2236"          # Primary title ink on light
SURFACE = "E8EFF6"       # Subtle light tint
WHITE = "FFFFFF"
INK = "132231"           # Body ink on light
SLATE = "394E61"         # Secondary ink on light
MUTE_L = "566B7D"        # Caption / footer ink on light
RULE_L = "758A9E"        # Divider on light

AMBER_MARK = "D97706"
AMBER_TXT = "9A4E00"
AMBER_TINT = "FDF4E3"
CYAN_MARK = "0D94A8"
CYAN_TXT = "0A6876"
CYAN_TINT = "E7F6F8"

FONT_CN = "Microsoft YaHei"
FONT_EN = "Segoe UI"
FONT_MONO = "Consolas"

T_HERO = 44.0
T_TITLE = 22.5
T_BODY = 13.5

dk.set_palette(
    deep=NAVY,
    blue=CYAN_TXT,
    teal=CYAN_TXT,
    magenta=AMBER_TXT,
    slate=SLATE,
    mute=MUTE_L,
    tint=SURFACE,
    font=FONT_EN,
    display=FONT_EN,
    eafont=FONT_CN,
    eadisplay=FONT_CN,
    mono=FONT_MONO,
    accents=[CYAN_MARK, AMBER_MARK, NAVY, "3C7A89", "D99B26"],
)
dk.CJK_SPACING = "spaced"

W, H = 13.333, 7.5
LM, RM = 0.60, 0.60
CW = W - LM - RM  # 12.133 in

_ALIGN = {"left": PP_ALIGN.LEFT, "center": PP_ALIGN.CENTER, "right": PP_ALIGN.RIGHT}
_ANCHOR = {"top": MSO_ANCHOR.TOP, "middle": MSO_ANCHOR.MIDDLE, "bottom": MSO_ANCHOR.BOTTOM}

# ── C SYNTAX TOKENIZER ────────────────────────────────────────────────────────
_C_KEYWORDS = {
    "void", "int", "float", "double", "char", "static", "const", "struct",
    "if", "else", "for", "while", "return", "continue", "break", "NULL",
}
_C_TYPES = {
    "GameState", "Fleet", "Vec2", "Resource", "SkillType", "Planet",
    "PHASE_BATTLE", "MAX_FLEETS", "MAX_RESOURCES", "PICKUP_R", "EDGE",
    "MAP_W", "MAP_H", "EVT_PICKUP",
}
_TOKEN_RE = re.compile(
    r"(/\*.*?\*/|//.*$|"
    r"\b\d+(?:\.\d+)?(?:e[+-]?\d+)?f?\b|"
    r"\b[A-Za-z_][A-Za-z0-9_]*\b|"
    r"->|<=|>=|==|!=|&&|\|\||\+\+|--|\+=|-=|"
    r"[{}\[\];,.<>!=+\-*/&|:]|"
    r"\s+|\S)"
)


def _tokenize_c(code_str: str):
    """Yield (text, color_hex, bold, italic) tokens for a single line of C."""
    tokens = []
    parts = [m.group(0) for m in _TOKEN_RE.finditer(code_str)]
    n = len(parts)
    for idx, tok in enumerate(parts):
        if tok.startswith("/*") or tok.startswith("//"):
            tokens.append((tok, SYN_CMT, False, True))
        elif tok in _C_KEYWORDS:
            tokens.append((tok, SYN_KW, True, False))
        elif tok in _C_TYPES:
            tokens.append((tok, SYN_TYPE, True, False))
        elif re.fullmatch(r"\d+(?:\.\d+)?(?:e[+-]?\d+)?f?", tok):
            tokens.append((tok, SYN_NUM, False, False))
        elif re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", tok):
            # Lookahead for '(' -> function call/definition
            nxt = parts[idx + 1] if idx + 1 < n else ""
            if nxt.startswith("("):
                tokens.append((tok, SYN_FN, True, False))
            else:
                tokens.append((tok, SYN_PLAIN, False, False))
        else:
            tokens.append((tok, SYN_PLAIN, False, False))
    return tokens


# ── SHAPE & TYPOGRAPHY HELPERS ────────────────────────────────────────────────
def rgb(hex_s):
    return RGBColor.from_string(hex_s)


def fill_bg(slide, color_hex):
    f = slide.background.fill
    f.solid
    f.fore_color.rgb = rgb(color_hex)


def _set_ea_font(run, ea_name=FONT_CN):
    rPr = run._r.get_or_add_rPr
    for tag in ("a:ea", "a:cs"):
        el = rPr.find(qn(tag))
        if el is None:
            rPr.append(
                parse_xml(
                    f'<{tag} xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
                    f'typeface="{ea_name}"/>'
                )
            )
        else:
            el.set("typeface", ea_name)


def rect(slide, x, y, w, h, fill=None, line=None, line_w=0.85, radius=None):
    st = MSO_SHAPE.ROUNDED_RECTANGLE if radius else MSO_SHAPE.RECTANGLE
    sh = slide.shapes.add_shape(st, Inches(x), Inches(y), Inches(w), Inches(h))
    if radius:
        try:
            sh.adjustments[0] = radius
        except Exception:
            pass
    if fill:
        sh.fill.solid
        sh.fill.fore_color.rgb = rgb(fill)
    else:
        sh.fill.background
    if line:
        sh.line.color.rgb = rgb(line)
        sh.line.width = Pt(line_w)
    else:
        sh.line.fill.background
    dk.adopt(sh)
    return sh


def chip(slide, x, y, w, h, label, *, fill=PANEL, line=None, text_c=WHITE, size=12.5, bold=True, radius=0.18, font=FONT_CN, align="center"):
    sh = rect(slide, x, y, w, h, fill=fill, line=line, line_w=1.0 if line else 0.75, radius=radius)
    tf = sh.text_frame
    tf.word_wrap = False
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    tf.margin_left = Inches(0.10)
    tf.margin_right = Inches(0.10)
    tf.margin_top = Inches(0.02)
    tf.margin_bottom = Inches(0.02)
    p = tf.paragraphs[0]
    p.alignment = _ALIGN.get(align, PP_ALIGN.CENTER)
    p.space_before = Pt(0)
    p.space_after = Pt(0)
    r = p.add_run
    r.text = label
    r.font.size = Pt(size)
    r.font.bold = bold
    r.font.color.rgb = rgb(text_c)
    r.font.name = font
    _set_ea_font(r, FONT_CN)
    return sh


def txt(slide, x, y, w, h, paras, *, align="left", valign="top", ls=None, space_after=4, pad=None, wrap=True):
    use_ls = None if (ls is None or ls <= 1.08) else ls
    sh = dk.text(
        slide, x, y, w, h, paras,
        align=_ALIGN.get(align, PP_ALIGN.LEFT),
        anchor=_ANCHOR.get(valign, MSO_ANCHOR.TOP),
        space_after=space_after,
        line_spacing=use_ls,
        wrap=wrap,
    )
    if pad is not None:
        tf = sh.text_frame
        tf.margin_left = Inches(pad[0])
        tf.margin_top = Inches(pad[1])
        tf.margin_right = Inches(pad[2])
        tf.margin_bottom = Inches(pad[3])
    return sh


def hline(slide, x, y, w, *, dark=False, color=None, h=0.016):
    return rect(slide, x, y, w, h, fill=color or (LINE_DARK if dark else RULE_L))


def add_header(slide, page_num, total_pages, headline, *, section_tag=None, dark=True):
    fill_bg(slide, VOID if dark else BG_LIGHT)
    title_c = WHITE if dark else NAVY
    bar_c = AMBER if dark else CYAN_MARK

    pill_w = 1.92
    tw = CW - (pill_w + 0.20 if section_tag else 0.0)
    txt(
        slide, LM, 0.28, tw, 0.62,
        [[(headline, T_TITLE, title_c, True, False, FONT_CN)]],
        valign="middle", ls=1.05, pad=(0, 0, 0, 0),
    )
    rect(slide, 0, 0, W, 0.06, fill=bar_c)

    if section_tag:
        chip(
            slide, W - RM - pill_w, 0.39, pill_w, 0.38, section_tag,
            fill=PANEL if dark else NAVY,
            line=AMBER if dark else None,
            text_c=AMBER if dark else WHITE,
            size=12.5, bold=True, radius=0.16,
        )
    hline(slide, LM, 1.02, CW, dark=dark)

    # Consistent unobtrusive footer
    txt(
        slide, LM, 7.06, 6.60, 0.28,
        [[("THE EMPIRE · 帝国余烬：暗林法则  |  南京大学新生学院 · 《智能程序设计-C》", 10.5, MUTE_D if dark else MUTE_L, False, False, FONT_CN)]],
        valign="middle", ls=1.0, pad=(0, 0, 0, 0), wrap=False,
    )
    txt(
        slide, W - RM - 1.10, 7.06, 1.10, 0.28,
        [[(f"{page_num:02d} / {total_pages:02d}", 11.5, AMBER if dark else MUTE_L, True, False, FONT_MONO)]],
        align="right", valign="middle", ls=1.0, pad=(0, 0, 0, 0), wrap=False,
    )


def add_code_panel(slide, x, y, w, h, *, filename, badge, lines, accent=CYAN, code_size=10.0):
    """Render a sleek V2-promo-style syntax-highlighted verbatim C code panel.

    `lines` is a list of tuples: (line_no_str, code_str, is_highlight)
    Uses flush zero-gap rows so highlighted bands align pixel-perfectly with zero overlap.
    """
    hl_fill = HL_CYAN if accent == CYAN else HL_AMBER

    # Outer code card background & crisp accent border
    rect(slide, x, y, w, h, fill=CODE_BG, line=LINE_DARK, line_w=1.0)
    rect(slide, x, y, w, 0.04, fill=accent)

    # Flush editor title bar
    hdr_h = 0.42
    rect(slide, x + 0.01, y + 0.04, w - 0.02, hdr_h, fill=CODE_TOP, line=None)
    txt(
        slide, x + 0.16, y + 0.06, 3.60, hdr_h - 0.04,
        [[(filename, 11.5, WHITE, True, False, FONT_MONO)]],
        valign="middle", ls=1.0, pad=(0, 0, 0, 0), wrap=False,
    )
    txt(
        slide, x + w - 2.35, y + 0.06, 2.20, hdr_h - 0.04,
        [[(badge, 10.8, accent, True, False, FONT_CN)]],
        align="right", valign="middle", ls=1.0, pad=(0, 0, 0, 0), wrap=False,
    )

    # Flush code lines inside body region
    body_y = y + 0.04 + hdr_h + 0.08
    body_h = h - (0.04 + hdr_h + 0.14)
    n = len(lines)
    row_h = body_h / n

    bar_w = 0.05
    row_x = x + 0.04 + bar_w
    row_w = w - 0.08 - bar_w

    for idx, (lno, code_str, is_hl) in enumerate(lines):
        ry = body_y + idx * row_h
        if is_hl:
            # Flush left glowing accent bar + tinted row shape
            rect(slide, x + 0.04, ry, bar_w, row_h, fill=accent, line=None)
        sh = rect(slide, row_x, ry, row_w, row_h, fill=hl_fill if is_hl else CODE_BG, line=None)
        tf = sh.text_frame
        tf.word_wrap = False
        tf.vertical_anchor = MSO_ANCHOR.MIDDLE
        tf.margin_left = Inches(0.08)
        tf.margin_right = Inches(0.06)
        tf.margin_top = Inches(0.00)
        tf.margin_bottom = Inches(0.00)
        p = tf.paragraphs[0]
        p.alignment = PP_ALIGN.LEFT
        p.space_before = Pt(0)
        p.space_after = Pt(0)

        # Line number gutter (fixed 4-char width: "114 ")
        r_ln = p.add_run
        r_ln.text = f"{lno:>3}  " if lno else "     "
        r_ln.font.name = FONT_MONO
        r_ln.font.size = Pt(code_size - 0.5)
        r_ln.font.bold = is_hl
        r_ln.font.color.rgb = rgb(accent if is_hl else SYN_LNUM)
        _set_ea_font(r_ln, FONT_CN)

        # Syntax-colored code tokens
        for tok_txt, tok_col, tok_bold, tok_italic in _tokenize_c(code_str):
            r = p.add_run
            r.text = tok_txt
            r.font.name = FONT_MONO
            r.font.size = Pt(code_size)
            r.font.bold = tok_bold or (is_hl and tok_col == SYN_PLAIN)
            r.font.italic = tok_italic
            r.font.color.rgb = rgb(tok_col)
            _set_ea_font(r, FONT_CN)


def add_member_split_slide(
    prs, *, page_num, total_pages, headline, section_tag,
    img_file, img_caption, cues,
    code_filename, code_badge, code_lines, accent, notes
):
    """Build one clean V2-promo-style split-screen member slide:
    Left = 16:9 real gameplay + 3 punchy 1-line cues | Right = syntax-highlighted verbatim C.
    """
    sl = dk.add_slide(prs)
    add_header(sl, page_num, total_pages, headline, section_tag=section_tag, dark=True)

    # ── LEFT COLUMN: Real Gameplay (16:9) + 3 Airy Speaking Cues ──
    lw = 5.62
    img_bar_h = 0.30
    img_h = 3.16  # 5.62 / 3.16 = 1.778 (exact 16:9)
    top_y = 1.22

    # Flush live gameplay header bar + crisp 16:9 screenshot
    rect(sl, LM, top_y, lw, img_bar_h, fill=CODE_TOP, line=accent, line_w=0.9)
    txt(
        sl, LM + 0.14, top_y + 0.02, lw - 0.28, img_bar_h - 0.04,
        [[("● 实机画面 · ", 11.0, accent, True, False, FONT_CN),
          (img_caption, 11.0, ICE, False, False, FONT_CN)]],
        valign="middle", ls=1.0, pad=(0, 0, 0, 0), wrap=False,
    )
    img_y = top_y + img_bar_h
    rect(sl, LM, img_y, lw, img_h, fill=PANEL, line=accent, line_w=1.0)
    dk.picture(sl, str(ASSETS / img_file), LM + 0.02, img_y + 0.02, lw - 0.04, img_h - 0.04, fit="cover", alt=img_caption)

    # 3 airy speaking cues below gameplay (y = 4.84 .. 6.76) — clean 2-line hierarchy, zero orphan wrap
    cue_y = img_y + img_h + 0.18
    cue_h = 0.56
    cue_gap = 0.12
    for idx, (lead, body) in enumerate(cues):
        cy = cue_y + idx * (cue_h + cue_gap)
        rect(sl, LM, cy, lw, cue_h, fill=PANEL, line=LINE_DARK, line_w=0.75)
        chip(
            sl, LM, cy, 0.54, cue_h, f"0{idx + 1}",
            fill=accent, text_c=VOID, size=12.5, bold=True, radius=None, font=FONT_MONO,
        )
        txt(
            sl, LM + 0.66, cy + 0.05, lw - 0.78, 0.24,
            [[(lead, 12.2, accent, True, False, FONT_CN)]],
            valign="middle", ls=1.0, pad=(0, 0, 0, 0), wrap=False,
        )
        txt(
            sl, LM + 0.66, cy + 0.30, lw - 0.78, 0.22,
            [[(body, 11.2, ICE, False, False, FONT_CN)]],
            valign="middle", ls=1.0, pad=(0, 0, 0, 0), wrap=False,
        )

    # ── RIGHT COLUMN: Verbatim Syntax-Highlighted C Source Panel ──
    rx = LM + lw + 0.25  # 6.47
    rw = W - RM - rx     # 6.263
    rh = 5.54            # 1.22 .. 6.76
    add_code_panel(
        sl, rx, top_y, rw, rh,
        filename=code_filename,
        badge=code_badge,
        lines=code_lines,
        accent=accent,
        code_size=10.0,
    )

    dk.speaker_notes(sl, notes)
    return sl


# ── BUILD DECK ────────────────────────────────────────────────────────────────
def build_deck:
    prs = dk.blank_deck(W, H)
    TOTAL = 8

    # =========================================================================
    # SLIDE 1 — COVER (DARK · Deep Space Cold Steel + Stargate Hero)
    # =========================================================================
    s1 = dk.add_slide(prs)
    fill_bg(s1, VOID)
    rect(s1, 0, 0, W, 0.08, fill=AMBER)
    rect(s1, LM, 0.58, 0.07, 6.24, fill=AMBER)

    txt(s1, LM + 0.28, 0.58, 6.30, 0.34, [
        [("南京大学新生学院 · 《智能程序设计-C》期末课程设计答辩", 13.5, CYAN, True, False, FONT_CN)]
    ], ls=1.0, pad=(0, 0, 0, 0))

    txt(s1, LM + 0.28, 1.06, 6.30, 0.86, [
        [("THE EMPIRE", T_HERO, WHITE, True, False, FONT_EN)]
    ], ls=1.0, pad=(0, 0, 0, 0))

    txt(s1, LM + 0.28, 2.02, 6.30, 1.06, [
        [("帝国余烬 · 暗林法则（V40）", 24.0, AMBER, True, False, FONT_CN)],
        [("基础 C 语言内核 × AI 3D 视效赋能的深空策略博弈", 15.5, ICE, False, False, FONT_CN)],
    ], ls=1.28, space_after=4, pad=(0, 0, 0, 0))

    # 3 crisp summary pills (airy!)
    px = LM + 0.28
    for lbl, col, pw in [
        ("1,151 行手写 C 核心", CYAN, 1.98),
        ("AI 生成 3D 驾驶舱", AMBER, 1.88),
        ("60 FPS 实机博弈", CYAN, 1.78),
    ]:
        chip(s1, px, 3.34, pw, 0.44, lbl, fill=PANEL, line=col, text_c=WHITE, size=12.5, bold=True, radius=0.18)
        px += pw + 0.18

    hline(s1, LM + 0.28, 4.10, 6.08, dark=True)

    txt(s1, LM + 0.28, 4.26, 6.08, 0.32, [
        [("制作团队（南京大学新生学院 · 2026 级）", 13.5, AMBER, True, False, FONT_CN)]
    ], ls=1.0, pad=(0, 0, 0, 0))

    members = [
        ("成员 A", "", "src/combat.c   · 物理 / 旋转激光 / 文件 I/O"),
        ("成员 B", "", "src/vision.c   · 分层战争迷雾与侦测"),
        ("成员 C", "", "src/skill.c    · 轨道遗迹与 20 种技能"),
        ("成员 D", "", "src/alliance.c · 暗林结盟与终局破盟"),
    ]
    my = 4.70
    for name, sid, role in members:
        txt(s1, LM + 0.28, my, 0.90, 0.32, [[(name, 13.5, WHITE, True, False, FONT_CN)]], ls=1.0, pad=(0, 0, 0, 0), wrap=False)
        txt(s1, LM + 1.22, my, 1.24, 0.32, [[(sid, 12.5, CYAN, True, False, FONT_MONO)]], ls=1.0, pad=(0, 0, 0, 0), wrap=False)
        txt(s1, LM + 2.52, my, 3.96, 0.32, [[(role, 12.2, MUTE_D, False, False, FONT_CN)]], ls=1.0, pad=(0, 0, 0, 0), wrap=False)
        my += 0.45

    # Right hero visual (Stargate)
    hx, hy, hw, hh = 7.36, 0.58, 5.37, 6.24
    rect(s1, hx, hy, hw, hh, fill=PANEL, line=AMBER, line_w=1.2)
    dk.picture(s1, str(ASSETS / "stargate_hero.jpg"), hx + 0.04, hy + 0.04, hw - 0.08, hh - 0.54, fit="cover", alt="THE EMPIRE 星门主界面")
    txt(
        s1, hx + 0.16, hy + hh - 0.44, hw - 0.32, 0.38,
        [[("V40 星门 3D 主界面（界面内嵌制作者院系 / 学号 / 姓名）", 11.2, ICE, False, False, FONT_CN)]],
        align="center", valign="middle", ls=1.0, pad=(0, 0, 0, 0), wrap=False,
    )

    dk.speaker_notes(
        s1,
        "【0:00–0:15】各位老师、同学好！我们是南京大学新生学院成员 A、成员 B、成员 C、成员 D小组，"
        "今天汇报《THE EMPIRE：帝国余烬·暗林法则》C 语言课程设计。"
    )

    # =========================================================================
    # SLIDE 2 — DESIGN PHILOSOPHY: AI VISUAL SHELL × SIMPLE C CORE (DARK)
    # =========================================================================
    s2 = dk.add_slide(prs)
    add_header(s2, 2, TOTAL, "设计理念：AI 生成 3D 画面，极简 C 语言驱动复杂博弈", section_tag="01 架构与边界", dark=True)

    col_w = 5.88
    col_gap = 0.37
    card_y = 1.28
    card_h = 3.84

    # Left Card: AI-Generated Visual Shell & Scaffolding
    rect(s2, LM, card_y, col_w, card_h, fill=PANEL, line=LINE_DARK, line_w=0.95)
    rect(s2, LM, card_y, col_w, 0.06, fill=CYAN)
    txt(s2, LM + 0.26, card_y + 0.24, col_w - 0.52, 0.38, [
        [("AI 辅助生成的视效与外围框架", 17.5, CYAN, True, False, FONT_CN)]
    ], ls=1.0, pad=(0, 0, 0, 0))
    chip(
        s2, LM + 0.26, card_y + 0.72, 3.65, 0.36, "只负责「画出来」与「连起来」",
        fill=CODE_TOP, line=CYAN, text_c=ICE, size=12.0, bold=True, radius=0.14, align="left",
    )

    ai_points = [
        ("前端 3D 画面全部由 AI 生成", "Three.js 驾驶舱、星门光效、激光粒子与 HUD 界面均由 AI 构建。"),
        ("跨语言桥接与外围底座", "Python WebSocket 服务、bridge_api 桥接及 5 支 AI 舰长。"),
        ("清晰声明人机代码边界", "外围视觉零人工硬写图形学，避免喧宾夺主，聚焦 C 语言本质。"),
    ]
    py2 = card_y + 1.28
    for pt_h, pt_b in ai_points:
        txt(s2, LM + 0.26, py2, col_w - 0.52, 0.72, [
            [("▸  ", 13.5, CYAN, True, False, FONT_CN), (pt_h, 13.5, WHITE, True, False, FONT_CN)],
            [("     " + pt_b, 12.0, MUTE_D, False, False, FONT_CN)],
        ], ls=1.20, space_after=2, pad=(0, 0, 0, 0))
        py2 += 0.82

    # Right Card: 4-Member Handwritten Foundational C Core
    rx2 = LM + col_w + col_gap
    rect(s2, rx2, card_y, col_w, card_h, fill=PANEL, line=AMBER, line_w=1.15)
    rect(s2, rx2, card_y, col_w, 0.06, fill=AMBER)
    txt(s2, rx2 + 0.26, card_y + 0.24, col_w - 0.52, 0.38, [
        [("四人手写基础 C 核心（1,151 行）", 17.5, AMBER, True, False, FONT_CN)]
    ], ls=1.0, pad=(0, 0, 0, 0))
    chip(
        s2, rx2 + 0.26, card_y + 0.72, 4.35, 0.36, "人均 238 有效行（≥ 200）· 100% 掌控核心规则",
        fill=HL_AMBER, line=AMBER, text_c=AMBER, size=12.0, bold=True, radius=0.14, align="left",
    )

    c_points = [
        ("仅用教材前 9 章基础语法", "结构体、数组、for/if 分支、三角函数与 fopen 文件读写。"),
        ("独占游戏全部底层裁决", "物理运动、旋转激光、战争迷雾、技能槽位、暗林结盟与破盟。"),
        ("简单源码撬动复杂体验", "60 FPS 算出的纯粹 C 数值，经 AI 3D 视效放大成震撼深空对战。"),
    ]
    py2 = card_y + 1.28
    for pt_h, pt_b in c_points:
        txt(s2, rx2 + 0.26, py2, col_w - 0.52, 0.72, [
            [("▸  ", 13.5, AMBER, True, False, FONT_CN), (pt_h, 13.5, WHITE, True, False, FONT_CN)],
            [("     " + pt_b, 12.0, ICE, False, False, FONT_CN)],
        ], ls=1.20, space_after=2, pad=(0, 0, 0, 0))
        py2 += 0.82

    # Bottom Clean 3-Stage Architecture Pipeline + Motto
    pipe_y = 5.38
    pipe_h = 1.38
    rect(s2, LM, pipe_y, CW, pipe_h, fill=CODE_BG, line=LINE_DARK, line_w=0.9)

    node_w = 3.40
    node_h = 0.76
    ny = pipe_y + 0.16
    nodes = [
        (LM + 0.24, "四人手写 C 核心 DLL", "combat · vision · skill · alliance", AMBER),
        (LM + 4.36, "Python 60FPS 状态桥接", "按战争迷雾裁剪为 JSON 帧", CYAN),
        (LM + 8.48, "AI 生成 Three.js 驾驶舱", "1080p 星门 / 激光 / 护盾呈现", CYAN),
    ]
    for nx, nt, ns, nc in nodes:
        rect(s2, nx, ny, node_w, node_h, fill=PANEL, line=nc, line_w=1.0)
        txt(s2, nx + 0.12, ny + 0.08, node_w - 0.24, 0.30, [[(nt, 13.5, nc, True, False, FONT_CN)]], align="center", ls=1.0, pad=(0, 0, 0, 0), wrap=False)
        txt(s2, nx + 0.12, ny + 0.42, node_w - 0.24, 0.26, [[(ns, 11.2, ICE, False, False, FONT_CN)]], align="center", ls=1.0, pad=(0, 0, 0, 0), wrap=False)

    # Arrows between nodes
    txt(s2, LM + 3.68, ny + 0.14, 0.64, 0.46, [[("━━▶", 16.0, AMBER, True, False, FONT_CN)]], align="center", valign="middle", ls=1.0, pad=(0, 0, 0, 0), wrap=False)
    txt(s2, LM + 7.80, ny + 0.14, 0.64, 0.46, [[("━━▶", 16.0, CYAN, True, False, FONT_CN)]], align="center", valign="middle", ls=1.0, pad=(0, 0, 0, 0), wrap=False)

    txt(
        s2, LM + 0.24, pipe_y + 1.00, CW - 0.48, 0.28,
        [[("THE SIMPLEST CODES  ·  THE MOST FORESIGHTFUL SCHEMES   ——   用最基础的 C 代码，驱动最立体的策略博弈", 11.5, MUTE_D, True, False, FONT_CN)]],
        align="center", valign="middle", ls=1.0, pad=(0, 0, 0, 0), wrap=False,
    )

    dk.speaker_notes(
        s2,
        "【0:15–0:40】先说明人机代码边界：前端 3D 驾驶舱、星门特效、Python 桥接与外围框架全部由 AI 生成，只负责画面呈现与通信；"
        "全部物理碰撞、激光打击、迷雾、技能和暗林结盟，由四人手写的 1,151 行基础 C 语言（人均 238 有效行）独占——用前 9 章简单语法驱动复杂深空博弈。"
    )

    # =========================================================================
    # SLIDE 3 — TEAM DIVISION & SHARED GAMESTATE CONTRACT (LIGHT BREATH)
    # =========================================================================
    s3 = dk.add_slide(prs)
    add_header(s3, 3, TOTAL, "四人分工与公共数据契约：围绕 GameState *s 并行协作", section_tag="02 四人分工", dark=False)

    cards = [
        (
            "01 · 成员 A", "", "src/combat.c", "348 行 / 276 有效行",
            "掌控运动、星球碰撞、限速激光打击与文件 I/O",
            ["atan2f 最短弧 + 点积", "fopen 读配置 / 写战报"],
            CYAN_MARK, CYAN_TXT, CYAN_TINT,
        ),
        (
            "02 · 成员 B", "", "src/vision.c", "282 行 / 239 有效行",
            "掌控三张二维迷雾矩阵、视野共享与隐形反制",
            ["三张二维数组矩阵", "for 循环聚合视野"],
            CYAN_MARK, CYAN_TXT, CYAN_TINT,
        ),
        (
            "03 · 成员 C", "", "src/skill.c", "332 行 / 258 有效行",
            "掌控极坐标遗迹刷新、8 格技能槽与击杀继承",
            ["cosf/sinf 极坐标防重叠", "8 格结构体数组查重"],
            AMBER_MARK, AMBER_TXT, AMBER_TINT,
        ),
        (
            "04 · 成员 D", "", "src/alliance.c", "189 行 / 178 有效行",
            "掌控单向 3 人结盟状态机、阵亡压缩与终局破盟",
            ["if-else 五态分支机", "teamSeen[] 桶计数破盟"],
            AMBER_MARK, AMBER_TXT, AMBER_TINT,
        ),
    ]

    cw3 = 2.88
    cg3 = 0.204
    cy3 = 1.28
    ch3 = 3.96
    for idx, (mname, msid, mfile, mlines, mdesc, mtags, c_mark, c_txt, c_tint) in enumerate(cards):
        cx = LM + idx * (cw3 + cg3)
        rect(s3, cx, cy3, cw3, ch3, fill=WHITE, line=RULE_L, line_w=0.9)
        rect(s3, cx, cy3, cw3, 0.08, fill=c_mark)

        txt(s3, cx + 0.18, cy3 + 0.20, cw3 - 0.36, 0.34, [[(mname, 15.5, NAVY, True, False, FONT_CN)]], ls=1.0, pad=(0, 0, 0, 0), wrap=False)
        txt(s3, cx + 0.18, cy3 + 0.62, cw3 - 0.36, 0.26, [[(msid, 11.5, MUTE_L, True, False, FONT_MONO)]], ls=1.0, pad=(0, 0, 0, 0), wrap=False)

        chip(s3, cx + 0.18, cy3 + 1.00, cw3 - 0.36, 0.38, mfile, fill=NAVY, text_c=WHITE, size=12.0, bold=True, radius=0.12, font=FONT_MONO)
        txt(s3, cx + 0.18, cy3 + 1.46, cw3 - 0.36, 0.26, [[(mlines, 11.5, c_txt, True, False, FONT_CN)]], align="center", ls=1.0, pad=(0, 0, 0, 0), wrap=False)

        txt(s3, cx + 0.18, cy3 + 1.86, cw3 - 0.36, 0.88, [
            [(mdesc, 12.8, INK, True, False, FONT_CN)]
        ], ls=1.24, pad=(0, 0, 0, 0))

        # 2 crisp syntax tags at bottom of card
        ty = cy3 + 2.90
        for tg in mtags:
            chip(s3, cx + 0.18, ty, cw3 - 0.36, 0.38, tg, fill=c_tint, line=c_mark, text_c=c_txt, size=11.5, bold=True, radius=0.14)
            ty += 0.48

    # Bottom Dark Unified Contract Bar (GameState *s)
    by3 = 5.48
    bh3 = 1.28
    rect(s3, LM, by3, CW, bh3, fill=NAVY, line=CYAN_MARK, line_w=1.1)
    rect(s3, LM, by3, 0.10, bh3, fill=AMBER)

    txt(s3, LM + 0.28, by3 + 0.18, 4.10, 0.36, [
        [("统一数据契约：include/types.h", 15.0, AMBER, True, False, FONT_CN)]
    ], ls=1.0, pad=(0, 0, 0, 0), wrap=False)
    txt(s3, LM + 0.28, by3 + 0.62, 4.10, 0.44, [
        [("四模块共用唯一指针 GameState *s，零全局变量冲突", 12.0, ICE, False, False, FONT_CN)]
    ], ls=1.15, pad=(0, 0, 0, 0))

    # 5 crisp shared array/matrix pills
    fields = [
        ("fleets[6]", "舰队坐标/血量/技能"),
        ("planets[14]", "星图星球障碍"),
        ("resources[36]", "轨道遗迹资源"),
        ("alliances[6]", "战队成员名单"),
        ("3 张迷雾矩阵", "可见性权限表"),
    ]
    fx = LM + 4.58
    fw = 1.36
    fg = 0.14
    for fn_lbl, fn_sub in fields:
        rect(s3, fx, by3 + 0.22, fw, 0.84, fill=PANEL, line=LINE_DARK, line_w=0.8)
        txt(s3, fx + 0.06, by3 + 0.30, fw - 0.12, 0.30, [[(fn_lbl, 11.2, CYAN, True, False, FONT_MONO)]], align="center", ls=1.0, pad=(0, 0, 0, 0), wrap=False)
        txt(s3, fx + 0.06, by3 + 0.66, fw - 0.12, 0.28, [[(fn_sub, 9.8, MUTE_D, False, False, FONT_CN)]], align="center", ls=1.0, pad=(0, 0, 0, 0), wrap=False)
        fx += fw + fg

    dk.speaker_notes(
        s3,
        "【0:40–1:00】四人围绕 types.h 中的唯一指针 GameState *s 并行协作：成员 A写 combat.c，成员 B写 vision.c，成员 C写 skill.c，成员 D写 alliance.c。"
        "下面按左实机、右源码的分屏方式，逐一展示四位成员的底层 C 实现。"
    )

    # =========================================================================
    # SLIDE 4 — MEMBER 1: 成员 A (combat.c) — V2 SPLIT-SCREEN
    # =========================================================================
    add_member_split_slide(
        prs,
        page_num=4,
        total_pages=TOTAL,
        headline="成员 1 · 成员 A（combat.c）：三角函数与向量投影驱动激光战斗",
        section_tag="03 物理与战斗",
        img_file="gameplay_combat.jpg",
        img_caption="限速旋转激光灼烧、星球掩体截断与护盾碰撞",
        cues=[
            ("atan2f 最短弧限速转向", "1.35 rad/s 角速度追随准星，带惯性可绕飞躲避"),
            ("点积投影 + 垂距平方判交", "无开方高效判定激光命中，遇星球遮挡即时截断"),
            ("fopen / fscanf / fprintf", "开局读 empire_config.txt，终局自动导出战报"),
        ],
        code_filename="src/combat.c · L114–151",
        code_badge="成员 A · 276 有效行",
        accent=CYAN,
        code_lines=[
            ("114", "float dx = aimWorldPos.x - f->pos.x;", False),
            ("115", "float dy = aimWorldPos.y - f->pos.y;", False),
            ("117", "f->targetLaserAngle = atan2f(dy, dx);", True),
            ("120", "float diff = core_shortest_angle_diff(", True),
            ("",    "                 f->laserAngle, f->targetLaserAngle);", True),
            ("121", "float maxStep = g_laserAngularSpeed * dt;", False),
            ("123", "if (fabsf(diff) <= maxStep)", False),
            ("124", "    f->laserAngle = f->targetLaserAngle;", False),
            ("125", "else if (diff > 0.0f) f->laserAngle += maxStep;", False),
            ("127", "else                  f->laserAngle -= maxStep;", False),
            ("",    "/* ray_hit_circle: 激光射线与目标圆求交 */", False),
            ("134", "float lx = cosf(angleRad), ly = sinf(angleRad);", False),
            ("136", "float ex = center.x - origin.x;", False),
            ("137", "float ey = center.y - origin.y;", False),
            ("139", "float proj = ex * lx + ey * ly;       /* 方向投影 */", True),
            ("140", "if (proj < 0.0f || proj > maxRange) return -1.0f;", False),
            ("144", "float distSq = ex * ex + ey * ey;", False),
            ("145", "float perpSq = distSq - proj * proj;  /* 垂距平方 */", True),
            ("148", "if (perpSq <= hitR * hitR) return proj;", True),
        ],
        notes=(
            "【1:00–1:25】成员 1 成员 A负责 combat.c。左侧激光带转动惯性且会被星球遮挡；右侧代码用 atan2f 算方位，再按 1.35 rad/s 最短弧限速逼近消除甩头；"
            "求交只用点积算投影 proj、勾股算垂距平方，零开方精准判中并截断。模块内还用 fopen/fscanf/fprintf 读配置、写战报。"
        ),
    )

    # =========================================================================
    # SLIDE 5 — MEMBER 2: 成员 B (vision.c) — V2 SPLIT-SCREEN
    # =========================================================================
    add_member_split_slide(
        prs,
        page_num=5,
        total_pages=TOTAL,
        headline="成员 2 · 成员 B（vision.c）：二维数组与循环实现战争迷雾与侦测",
        section_tag="04 战争迷雾",
        img_file="gp_vision.jpg",
        img_caption="分层视野光环、小地图迷雾接触与敌舰现形",
        cues=[
            ("三张二维可见性矩阵", "14 星球全图常亮，敌舰/单位/资源每帧重算权限"),
            ("for 循环叠加盟友与信标", "遍历存活队友调用 alliance_is_allied 共享视野"),
            ("两行 if 过滤隐形炮台", "潜伏时直接跳过不入矩阵，开火计时期内强制显形"),
        ],
        code_filename="src/vision.c · L123–151, L213–222",
        code_badge="成员 B · 239 有效行",
        accent=CYAN,
        code_lines=[
            ("123", "selfRadius = calc_fleet_vision_radius(s, viewerFleetId);", False),
            ("124", "if (is_point_in_circle(s->fleets[viewerFleetId].pos,", True),
            ("",    "                                       selfRadius, pt))", True),
            ("125", "    return 1;                          /* 自身视野圈 */", False),
            ("128", "for (k = 0; k < s->fleetCount; k++) {", False),
            ("134", "    if (!s->fleets[k].alive) continue;", False),
            ("137", "    if (!alliance_is_allied(s, viewerFleetId, k))", True),
            ("138", "        continue;", False),
            ("141", "    allyRadius = calc_fleet_vision_radius(s, k);", False),
            ("142", "    if (is_point_in_circle(s->fleets[k].pos,", True),
            ("",    "                                      allyRadius, pt))", True),
            ("143", "        return 1;                      /* 盟友共享视野 */", False),
            ("145", "}", False),
            ("147", "if (check_beacon_vision(s, viewerFleetId, pt)) return 1;", False),
            ("151", "return 0;", False),
            ("",    "/* refresh_unit_visibility: 隐形星球炮台反制过滤 */", False),
            ("213", "if (ownerId == i || alliance_is_allied(s, i, ownerId))", False),
            ("214", "    s->unitVisible[i][u] = 1;", False),
            ("217", "if (du->stealthed && du->revealTimer <= 0.0f) continue;", True),
            ("220", "if (vision_is_point_visible(s, i, du->pos))", False),
            ("221", "    s->unitVisible[i][u] = 1;", False),
        ],
        notes=(
            "【1:25–1:50】成员 2 成员 B负责 vision.c。左侧可见视野环与小地图局部探测；右侧用三张二维矩阵存可见权限，"
            "先判自身圆圈，再 for 循环叠加盟友圆圈与探照灯信标；第 217 行一行 if 过滤潜伏中的隐形炮台，开火限时内才显形。"
        ),
    )

    # =========================================================================
    # SLIDE 6 — MEMBER 3: 成员 C (skill.c) — V2 SPLIT-SCREEN
    # =========================================================================
    add_member_split_slide(
        prs,
        page_num=6,
        total_pages=TOTAL,
        headline="成员 3 · 成员 C（skill.c）：极坐标生成与数组槽位撑起 20 种技能",
        section_tag="05 资源与技能",
        img_file="gp_skill.jpg",
        img_caption="环绕星球轨道遗迹拾取、被动增益弹窗与 8 格技能栏",
        cues=[
            ("极坐标 24 次防重叠采样", "cosf/sinf 绕星球轨道布放 36 枚遗迹，永不卡死"),
            ("8 格主动栏查重减冷却", "skill_grant 自动区分主动升阶与被动属性叠加"),
            ("拾取同步触发同盟共享", "一行 alliance_share_skill 让全队瞬时共享科技"),
        ],
        code_filename="src/skill.c · L127–135, L214–227",
        code_badge="成员 C · 258 有效行",
        accent=AMBER,
        code_lines=[
            ("",    "/* spawn_resource_on_planet: 极坐标环绕防重叠布放 */", False),
            ("127", "for (int k = 0; k < 24; k++) {", False),
            ("128", "    float a = core_rand_range(0.0f, 6.2831853f);", True),
            ("129", "    float R = pl->radius + core_rand_range(28.0f, 66.0f);", True),
            ("130", "    Vec2 c = {", False),
            ("",    "        clampf(pl->pos.x + cosf(a) * R, EDGE, MAP_W - EDGE),", True),
            ("",    "        clampf(pl->pos.y + sinf(a) * R, EDGE, MAP_H - EDGE)", True),
            ("131", "    };", False),
            ("133", "    if (pos_free_alive(s, slotIdx, c)) break;", False),
            ("134", "}", False),
            ("",    "/* skill_update_resources: 拾取、触发陷阱与战队共享 */", False),
            ("214", "for (int r = 0; r < MAX_RESOURCES; r++) {", False),
            ("215", "    Resource *res = &s->resources[r];", False),
            ("216", "    if (!res->alive ||", False),
            ("",    "        core_dist_sq(f->pos, res->pos) > PICKUP_R*PICKUP_R)", False),
            ("",    "        continue;", False),
            ("218", "    sk13_notify_resource_attempt(s, i, res->pos);", False),
            ("222", "    res->alive = 0;", False),
            ("223", "    skill_grant(s, i, res->grant);         /* 8格查重/升阶 */", True),
            ("224", "    alliance_share_skill(s, i, res->grant); /* 战队共享 */", True),
            ("226", "    break;", False),
        ],
        notes=(
            "【1:50–2:15】成员 3 成员 C负责 skill.c。左图是拾取轨道遗迹并填充 8 格技能栏；右侧上半段用极坐标 cosf/sinf 绕星球采样 24 次防重叠，"
            "下半段在拾取循环里先触发隐形炮台检测，再调用 skill_grant 查重升阶与 alliance_share_skill 全队同步共享。"
        ),
    )

    # =========================================================================
    # SLIDE 7 — MEMBER 4: 成员 D (alliance.c) — V2 SPLIT-SCREEN
    # =========================================================================
    add_member_split_slide(
        prs,
        page_num=7,
        total_pages=TOTAL,
        headline="成员 4 · 成员 D（alliance.c）：条件分支与桶计数演绎暗林破盟",
        section_tag="06 暗林结盟",
        img_file="gp_betray.jpg",
        img_caption="同盟集火对抗、阵亡淘汰与外敌清零前的残局交锋",
        cues=[
            ("if-else 五态单向结盟", "覆盖双独狼/并队/满员 5 种状态，严守 3 人上限"),
            ("阵亡压缩 + 技能双向同步", "队友阵亡数组前移补位，新入队即刻共享历史技能"),
            ("桶数组判外敌清零破盟", "仅剩唯一同盟且无独狼存活 → 自动强制破盟内战"),
        ],
        code_filename="src/alliance.c · L166–189（完整函数）",
        code_badge="成员 D · 178 有效行",
        accent=AMBER,
        code_lines=[
            ("166", "void alliance_check_dissolve(GameState *s)", False),
            ("167", "{", False),
            ("168", "    if (s == NULL || s->phase != PHASE_BATTLE) return;", False),
            ("169", "    int aliveTotal = 0, soloAlive = 0;", False),
            ("171", "    int teamSeen[MAX_FLEETS] = {0};      /* 桶数组计阵营 */", True),
            ("172", "    for (int i = 0; i < s->fleetCount; i++) {", False),
            ("173", "        if (!s->fleets[i].alive) continue;", False),
            ("174", "        aliveTotal++;", False),
            ("175", "        int aid = s->fleets[i].allianceId;", False),
            ("176", "        if (aid < 0 || aid >= MAX_FLEETS) soloAlive++;", False),
            ("179", "        else teamSeen[aid] = 1;", True),
            ("181", "    }", False),
            ("182", "    int distinctTeams = 0;", False),
            ("183", "    for (int t = 0; t < MAX_FLEETS; t++)", False),
            ("184", "        if (teamSeen[t]) distinctTeams++;", False),
            ("186", "    if (aliveTotal >= 2 && soloAlive == 0", True),
            ("",    "                       && distinctTeams == 1) {", True),
            ("187", "        dissolve_all_alliances(s);       /* 外敌清零破盟 */", True),
            ("188", "    }", False),
            ("189", "}", False),
        ],
        notes=(
            "【2:15–2:40】成员 4 成员 D负责 alliance.c。前期用五态 if-else 组建 3 人同盟共享视野技能；"
            "右侧完整的 20 行破盟函数只用桶数组 teamSeen[] 统计存活阵营，一旦独狼归零且只剩唯一战队，立刻强制破盟进入终局内战。"
        ),
    )

    # =========================================================================
    # SLIDE 8 — VERIFICATION & 3-MIN LIVE DEMO ROADMAP (DARK CLOSER)
    # =========================================================================
    s8 = dk.add_slide(prs)
    add_header(s8, 8, TOTAL, "工程验证闭环与 3 分钟现场实机演示", section_tag="07 验证与演示", dark=True)

    # Left: Playable Embedded 13.5s Gameplay MP4 + 3 Crisp Verification Badges
    vx, vy, vw, vh = LM, 1.28, 6.26, 3.52  # exact 16:9
    rect(s8, vx - 0.03, vy - 0.03, vw + 0.06, vh + 0.06, fill=PANEL, line=AMBER, line_w=1.3)
    s8.shapes.add_movie(
        str(ASSETS / "empire_gameplay_13s.mp4"),
        Inches(vx), Inches(vy), Inches(vw), Inches(vh),
        poster_frame_image=str(ASSETS / "empire_gameplay_poster_v2.png"),
        mime_type="video/mp4",
    )
    txt(
        s8, vx, vy + vh + 0.12, vw, 0.28,
        [[("▲ 点击画面直接播放 · 13.5 秒 V40 实机精华录屏（60 FPS 原生 HUD）", 11.5, CYAN, True, False, FONT_CN)]],
        align="center", valign="middle", ls=1.0, pad=(0, 0, 0, 0), wrap=False,
    )

    # 3 airy verification badges
    badges = [
        ("0 Err / 0 Warn", "GCC 严格编译通过", CYAN),
        ("67 / 67 [PASS]", "CLI 自动化测试全绿", AMBER),
        ("256 组星图", "轨道净空零重叠验证", CYAN),
    ]
    bw8 = 1.98
    bg8 = 0.16
    for idx, (bv, bd, bc) in enumerate(badges):
        bx = LM + idx * (bw8 + bg8)
        rect(s8, bx, 5.42, bw8, 1.34, fill=PANEL, line=LINE_DARK, line_w=0.85)
        rect(s8, bx, 5.42, bw8, 0.05, fill=bc)
        txt(s8, bx + 0.06, 5.62, bw8 - 0.12, 0.44, [[(bv, 16.5, bc, True, False, FONT_MONO)]], align="center", ls=1.0, pad=(0, 0, 0, 0), wrap=False)
        txt(s8, bx + 0.06, 6.18, bw8 - 0.12, 0.34, [[(bd, 11.5, ICE, False, False, FONT_CN)]], align="center", ls=1.0, pad=(0, 0, 0, 0), wrap=False)

    # Right: Airy 4-Step Live Demo Guide + Team Sign-off
    rx8, rw8 = 7.18, 5.55
    txt(s8, rx8, 1.24, rw8, 0.34, [
        [("接下来 3 分钟现场实机演示（4 步路线）", 15.5, AMBER, True, False, FONT_CN)]
    ], ls=1.0, pad=(0, 0, 0, 0), wrap=False)

    demo_steps = [
        ("01", "主界面铭牌与 27 课教程", "核验星门界面制作者信息，快速切入实机战场", CYAN),
        ("02", "限速旋转激光与星球掩体", "演示 combat.c 绕飞躲激光与射线星球截断", CYAN),
        ("03", "F1 迷雾对比与轨道拾取", "演示 vision.c 视野共享与 skill.c 8 格连招", AMBER),
        ("04", "G 键暗林破盟 + 文件 I/O", "演示外敌清零内战、配置文件读取与战报导出", AMBER),
    ]
    dy8 = 1.72
    for num, stitle, sdesc, sc in demo_steps:
        rect(s8, rx8, dy8, rw8, 0.68, fill=PANEL, line=LINE_DARK, line_w=0.8)
        chip(s8, rx8, dy8, 0.56, 0.68, num, fill=sc, text_c=VOID, size=13.5, bold=True, radius=None, font=FONT_MONO)
        txt(s8, rx8 + 0.72, dy8 + 0.07, rw8 - 0.84, 0.26, [[(stitle, 13.0, WHITE, True, False, FONT_CN)]], ls=1.0, pad=(0, 0, 0, 0), wrap=False)
        txt(s8, rx8 + 0.72, dy8 + 0.37, rw8 - 0.84, 0.24, [[(sdesc, 11.2, MUTE_D, False, False, FONT_CN)]], ls=1.0, pad=(0, 0, 0, 0), wrap=False)
        dy8 += 0.82

    # Sign-off Card
    sy8 = 5.14
    rect(s8, rx8, sy8, rw8, 1.62, fill=CODE_BG, line=AMBER, line_w=1.15)
    rect(s8, rx8, sy8, 0.09, 1.62, fill=AMBER)
    txt(s8, rx8 + 0.26, sy8 + 0.22, rw8 - 0.40, 0.42, [
        [("感谢老师与同学聆听 · 进入实机演示", 17.5, WHITE, True, False, FONT_CN)]
    ], ls=1.0, pad=(0, 0, 0, 0), wrap=False)
    txt(s8, rx8 + 0.26, sy8 + 0.74, rw8 - 0.40, 0.64, [
        [("南京大学新生学院 · 成员 A · 成员 B · 成员 C · 成员 D", 12.2, AMBER, True, False, FONT_CN)],
        [("  ·    ·    ·  ", 11.2, CYAN, False, False, FONT_MONO)],
    ], ls=1.30, space_after=4, pad=(0, 0, 0, 0))

    dk.speaker_notes(
        s8,
        "【2:40–3:05】整套 C 工程零警告编译，67 项单元测试与 256 组星图回归全过；左侧内嵌 13.5 秒战斗录屏。"
        "下面按右侧四步切入 3 分钟现场演示：星门铭牌、旋转激光、F1 迷雾、G 键暗林破盟及文件 I/O，谢谢大家！"
    )

    total_notes = sum(len(s.notes_slide.notes_text_frame.text) for s in prs.slides)
    print(f"Plan A (8-slide) Speaker Notes: {total_notes} chars (~{total_notes/300:.1f} min at 300 char/min)")

    print("Running deckkit.lint_layout(prs, strict=True)...")
    dk.lint_layout(prs, strict=True)

    OUT_PPTX.parent.mkdir(parents=True, exist_ok=True)
    prs.save(str(OUT_PPTX))
    dk.declare_delivery(str(OUT_PPTX), "presented", builds="builds", notes="notes")
    print(f"SAVED: {OUT_PPTX} ({OUT_PPTX.stat.st_size:,} bytes)")


if __name__ == "__main__":
    build_deck
